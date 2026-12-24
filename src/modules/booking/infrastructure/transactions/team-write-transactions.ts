import { randomUUID } from 'node:crypto';

import { advisoryLock, db, retryTransient, rollbackable } from '@lib/db';
import type { Rollbackable } from '@lib/db';
import { combine } from '@lib/result';
import { isDefined } from '@lib/utils';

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
import { assignmentsOf, bookingsOf, calendarsOf } from '../prisma/tenant-ownership';

import { writeBookingChange } from './booking-change-write';
import { writeCalendarNotice } from './calendar-notice';
import { lockResources } from './resource-locks';

import type { BookableResourceId } from '../../domain/models/ids';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type {
  BookingWithdrawal,
  EmployeeChange,
  EmployeeMove,
  EmployeeMoveOutcome,
  EmployeeSaveOutcome,
  EmployeeWriteError,
  StoredEmployee,
  WithdrawnBooking,
} from '../../domain/ports/team.repository';
import type { WriteScope } from '../prisma/tenant-ownership';

type Rollback = (refusal: EmployeeWriteError) => never;

/** The bookings holding `resourceId` that have not begun. */
const upcomingOf = ({ tx, scope, now }: WriteScope, resourceId: BookableResourceId) =>
  bookingsOf(scope, tx)
    .where((booking) => booking.status.in(['CONFIRMED', 'HELD']))
    .where((booking) => booking.start.gt(toRecordInstant(now)))
    .where((booking) => booking.assignments.some({ resourceId, isActive: true }))
    .select('id', 'locationId')
    .all();

async function withdrawnIds(
  write: WriteScope,
  resourceId: BookableResourceId,
  withdrawal: BookingWithdrawal | undefined,
): Promise<readonly string[]> {
  const ids = withdrawal?.bookingIds ?? [];
  return ids === 'upcoming' ? (await upcomingOf(write, resourceId)).map(({ id }) => id) : ids;
}

/**
 * Withdraws `resourceId` from each listed booking inside `write.tx`.
 * Bookings that already started, no longer take up time, or no longer hold the employee are skipped.
 * One that cannot be read, or that changed meanwhile, rolls back the entire transaction: nobody
 * leaves while a booking may still count on them.
 */
async function withdrawInTx(
  write: WriteScope,
  rollback: Rollback,
  leaving: {
    readonly resourceId: BookableResourceId;
    readonly withdrawal: BookingWithdrawal | undefined;
  },
): Promise<WithdrawnBooking[]> {
  const { resourceId, withdrawal } = leaving;
  const bookingIds = await withdrawnIds(write, resourceId, withdrawal);
  if (withdrawal === undefined || bookingIds.length === 0) {
    return [];
  }
  const { tx, scope, now } = write;
  const records = await bookingsOf(scope, tx)
    .where((booking) => booking.id.in([...bookingIds]))
    .select(...BOOKING_SELECT)
    .include('assignments', (units) => units.select(...ASSIGNMENT_SELECT))
    .all();
  const bookings = combine(records.map(toStoredBooking));
  if (bookings.isErr()) {
    return rollback(bookings.error);
  }

  const withdrawn: WithdrawnBooking[] = [];
  for (const stored of bookings.value) {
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
      return rollback(outcome.error);
    }
    withdrawn.push({ bookingId: next.id, serviceId: next.serviceId });
  }
  return withdrawn;
}

/**
 * Takes the locks a booking of the employee needs, so that it is either seen here or sees the
 * calendar saved here: theirs, and in one order those of every resource the withdrawals touch.
 */
async function lockCalendar(
  write: WriteScope,
  { stored, withdraw }: Pick<EmployeeChange, 'stored' | 'withdraw'>,
): Promise<void> {
  const bookingIds = await withdrawnIds(write, stored.id, withdraw);
  const units =
    bookingIds.length === 0
      ? []
      : await assignmentsOf(write.scope, write.tx)
          .where((unit) => unit.bookingId.in([...bookingIds]))
          .select('resourceId')
          .all();
  await lockResources(write, [
    stored.id,
    ...units.map((unit) => unit.resourceId).filter(isDefined),
  ]);
}

async function refuseUnreviewed(
  write: WriteScope,
  rollback: Rollback,
  { stored, reviewed }: Pick<EmployeeChange, 'stored' | 'reviewed'>,
): Promise<void> {
  if (reviewed === undefined) {
    return;
  }
  const upcoming = await upcomingOf(write, stored.id);
  const ids = new Set<string>(reviewed.ids);
  const places = reviewed.locationIds === 'all' ? null : new Set<string>(reviewed.locationIds);
  const isUnseen = upcoming.some(
    ({ id, locationId }) => !ids.has(id) && (places === null || places.has(locationId)),
  );
  if (isUnseen) {
    rollback(resourceStale());
  }
}

async function swapCalendar(
  write: WriteScope,
  rollback: Rollback,
  { stored, expected }: Pick<EmployeeChange, 'stored' | 'expected'>,
): Promise<StoredEmployee> {
  const { tx, scope, now } = write;
  const stamp = laterOf(now, asInstant(expected + 1));
  const { from, until } = versionWindow(expected);
  const swapped = await calendarsOf(scope, tx)
    .where({ id: stored.id })
    .where((resource) => resource.updatedAt.gte(from))
    .where((resource) => resource.updatedAt.lt(until))
    .updateAndCount({
      ...toEmployeeChangeColumns(stored),
      updatedAt: toRecordInstant(stamp),
    });
  if (swapped > 0) {
    return { ...stored, updatedAt: stamp };
  }
  const current = await calendarsOf(scope, tx).where({ id: stored.id }).select('id').first();
  return rollback(current === null ? resourceNotFound() : resourceStale());
}

export async function writeEmployeeChange(
  scope: BookingScope,
  change: EmployeeChange,
): Promise<Rollbackable<EmployeeSaveOutcome, EmployeeWriteError>> {
  const { now, notice = [], withdraw } = change;
  return rollbackable<EmployeeSaveOutcome, EmployeeWriteError>((rollback) =>
    retryTransient(() =>
      db.transaction(async (tx) => {
        const write: WriteScope = { tx, scope, now };
        await lockCalendar(write, change);
        await refuseUnreviewed(write, rollback, change);
        const saved = await swapCalendar(write, rollback, change);
        // The calendar's version always increases, so its messages keep the order of the changes.
        await writeCalendarNotice(
          { ...write, now: saved.updatedAt },
          {
            resourceId: saved.id,
            locationId: saved.locationId,
            parts: notice,
          },
        );
        return {
          saved,
          withdrawn: await withdrawInTx(write, rollback, {
            resourceId: saved.id,
            withdrawal: withdraw,
          }),
        };
      }),
    ),
  );
}

export async function writeEmployeeMove(
  scope: BookingScope,
  move: EmployeeMove,
): Promise<Rollbackable<EmployeeMoveOutcome, EmployeeWriteError>> {
  const { leave, create, now } = move;
  const { notice = [], ...newEmployee } = create;
  const newId = randomUUID();
  const stamp = toRecordInstant(now);

  return rollbackable<EmployeeMoveOutcome, EmployeeWriteError>((rollback) =>
    retryTransient(() =>
      db.transaction(async (tx) => {
        const write: WriteScope = { tx, scope, now };
        await advisoryLock(tx, `booking-team:${scope.websiteId}:${newEmployee.actorId}`);

        await lockCalendar(write, leave);
        await refuseUnreviewed(write, rollback, leave);
        const left = await swapCalendar(write, rollback, leave);
        const withdrawn = await withdrawInTx(write, rollback, {
          resourceId: left.id,
          withdrawal: leave.withdraw,
        });

        // Verify no other active calendar remains for this actor after deactivation.
        const conflicting = await calendarsOf(scope, tx)
          .where({ assignedActorId: newEmployee.actorId })
          .select('id')
          .first();
        if (conflicting !== null) {
          return rollback(employeeAlreadySetUp());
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

        return { left, created: { ...newEmployee, id: createdId, updatedAt: now }, withdrawn };
      }),
    ),
  );
}
