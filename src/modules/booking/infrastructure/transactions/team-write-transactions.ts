import { randomUUID } from 'node:crypto';

import { advisoryLock, db, retryTransient, rollbackWith, rollbackable } from '@lib/db';
import type { Rollbackable } from '@lib/db';
import type { ConflictAppError, NotFoundAppError } from '@lib/errors';

import { withdrawResource } from '../../domain/assignment/booking-assignment';
import {
  employeeAlreadySetUp,
  resourceNotFound,
  resourceStale,
} from '../../domain/errors/booking-errors';
import { assignmentNoticesOf } from '../../domain/models/actor-message';
import { toBookableResourceId } from '../../domain/models/ids';
import { asInstant, laterOf } from '../../domain/time/instant';
import { ASSIGNMENT_SELECT } from '../prisma/assignment-record-mapper';
import { BOOKING_SELECT, toStoredBooking } from '../prisma/booking-record-mapper';
import { toRecordInstant, versionWindow } from '../prisma/instant-record-mapper';
import { toEmployeeChangeColumns, toNewEmployeeColumns } from '../prisma/team-record-mapper';
import { bookingsOf, resourcesOf } from '../prisma/tenant-ownership';

import { writeBookingChange } from './booking-change-write';
import { writeCalendarNotice } from './calendar-notice';

import type { BookableResourceId, BookableServiceId, BookingId } from '../../domain/models/ids';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type {
  BookingWithdrawal,
  EmployeeChange,
  EmployeeMove,
  EmployeeMoveOutcome,
  EmployeeSaveOutcome,
} from '../../domain/ports/team.repository';
import type { WriteScope } from '../prisma/tenant-ownership';

const calendarsOf = (scope: BookingScope, tx: WriteScope['tx']) =>
  resourcesOf(scope, tx)
    .where({ type: 'employee', isActive: true })
    .where((resource) => resource.assignedActorId.isNotNull());

type TeamTxRefusal = ConflictAppError | NotFoundAppError;

interface WithdrawnEntry {
  readonly bookingId: BookingId;
  readonly serviceId: BookableServiceId;
}

/**
 * Withdraws `resourceId` from each listed booking inside `write.tx`.
 * Bookings that already started, are no longer confirmed, or no longer hold the employee are skipped;
 * any compare-and-swap conflict rolls back the entire transaction so state never splits.
 */
async function withdrawInTx(
  write: WriteScope,
  resourceId: BookableResourceId,
  withdrawal: BookingWithdrawal | undefined,
): Promise<WithdrawnEntry[] | ConflictAppError> {
  if (withdrawal === undefined || withdrawal.bookingIds.length === 0) {
    return [];
  }
  const { tx, scope, now } = write;
  const records = await bookingsOf(scope, tx)
    .where((booking) => booking.id.in([...withdrawal.bookingIds]))
    .select(...BOOKING_SELECT)
    .include('assignments', (units) => units.select(...ASSIGNMENT_SELECT))
    .all();

  const withdrawn: WithdrawnEntry[] = [];
  for (const record of records) {
    const parsed = toStoredBooking(record);
    if (parsed.isErr()) {
      continue;
    }
    const stored = parsed.value;
    const next = withdrawResource(stored.booking, resourceId, now);
    if (next === null) {
      continue;
    }
    const outcome = await writeBookingChange(write, {
      stored: { ...stored, booking: next },
      expected: { status: stored.booking.status, updatedAt: stored.booking.updatedAt },
      now,
      notices: assignmentNoticesOf(stored.booking, next),
      actorId: withdrawal.actorId,
    });
    if (outcome.kind === 'refused') {
      return outcome.error;
    }
    withdrawn.push({
      bookingId: outcome.stored.booking.id,
      serviceId: outcome.stored.booking.serviceId,
    });
  }
  return withdrawn;
}

async function swapCalendar(
  write: WriteScope,
  stored: EmployeeChange['stored'],
  expected: EmployeeChange['expected'],
): Promise<EmployeeChange['stored'] | TeamTxRefusal> {
  const { tx, scope, now } = write;
  const stamp = laterOf(now, asInstant(expected + 1));
  const swapped = await calendarsOf(scope, tx)
    .where({ id: stored.id })
    .where((resource) => resource.updatedAt.gte(versionWindow(expected).from))
    .where((resource) => resource.updatedAt.lt(versionWindow(expected).until))
    .updateAndCount({
      ...toEmployeeChangeColumns(stored),
      updatedAt: toRecordInstant(stamp),
    });
  if (swapped > 0) {
    return { ...stored, updatedAt: stamp };
  }
  const current = await calendarsOf(scope, tx).where({ id: stored.id }).select('id').first();
  return current === null ? resourceNotFound() : resourceStale();
}

export async function writeEmployeeChange(
  scope: BookingScope,
  change: EmployeeChange,
): Promise<Rollbackable<EmployeeSaveOutcome, TeamTxRefusal>> {
  const { stored, expected, now, notice = [], withdraw } = change;
  return rollbackable<EmployeeSaveOutcome, TeamTxRefusal>(() =>
    retryTransient(() =>
      db.transaction(async (tx) => {
        const write: WriteScope = { tx, scope, now };
        const saved = await swapCalendar(write, stored, expected);
        if (!('id' in saved)) {
          return rollbackWith(saved);
        }
        await writeCalendarNotice(write, {
          resourceId: saved.id,
          locationId: saved.locationId,
          parts: notice,
        });
        const withdrawn = await withdrawInTx(write, saved.id, withdraw);
        if (!Array.isArray(withdrawn)) {
          return rollbackWith(withdrawn);
        }
        return { saved, withdrawnBookingIds: withdrawn };
      }),
    ),
  );
}

export async function writeEmployeeMove(
  scope: BookingScope,
  move: EmployeeMove,
): Promise<Rollbackable<EmployeeMoveOutcome, TeamTxRefusal>> {
  const { leave, create, now } = move;
  const { notice = [], ...newEmployee } = create;
  const newId = randomUUID();
  const stamp = toRecordInstant(now);

  return rollbackable<EmployeeMoveOutcome, TeamTxRefusal>(() =>
    retryTransient(() =>
      db.transaction(async (tx) => {
        const write: WriteScope = { tx, scope, now };
        await advisoryLock(tx, `booking-team:${scope.websiteId}:${newEmployee.actorId}`);

        const left = await swapCalendar(write, leave.stored, leave.expected);
        if (!('id' in left)) {
          return rollbackWith(left);
        }

        const withdrawn = await withdrawInTx(write, left.id, leave.withdraw);
        if (!Array.isArray(withdrawn)) {
          return rollbackWith(withdrawn);
        }

        // Verify no other active calendar remains for this actor after deactivation.
        const conflicting = await calendarsOf(scope, tx)
          .where({ assignedActorId: newEmployee.actorId })
          .select('id')
          .first();
        if (conflicting !== null) {
          return rollbackWith(employeeAlreadySetUp());
        }

        await tx.orm.public.BookableResource.select('id').create({
          id: newId,
          tenantId: scope.tenantId,
          websiteId: scope.websiteId,
          ...toNewEmployeeColumns(newEmployee),
          createdAt: stamp,
          updatedAt: stamp,
        });

        const createdId = toBookableResourceId(newId);
        await writeCalendarNotice(write, {
          resourceId: createdId,
          locationId: newEmployee.locationId,
          parts: notice,
        });

        return {
          left,
          created: { ...newEmployee, id: createdId, updatedAt: now },
          withdrawnBookingIds: withdrawn,
        };
      }),
    ),
  );
}
