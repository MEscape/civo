import { randomUUID } from 'node:crypto';

import type { ActorId } from '@modules/auth';
import { toActorId } from '@modules/auth';

import { advisoryLock, createPersistenceFailures, db, retryTransient } from '@lib/db';
import type { ConflictAppError, InfrastructureAppError } from '@lib/errors';
import { combine, errAsync, fromThrowableAsync, ok, okAsync } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';
import { isDefined } from '@lib/utils';

import {
  BOOKING_ERROR_CODES as CODES,
  employeeAlreadySetUp,
} from '../../domain/errors/booking-errors';
import { isSentTo } from '../../domain/models/employee-coverage';
import { toBookableResourceId } from '../../domain/models/ids';
import { writeCalendarNotice } from '../transactions/calendar-notice';
import { writeEmployeeChange, writeEmployeeMove } from '../transactions/team-write-transactions';

import { toRecordInstant } from './instant-record-mapper';
import { EMPLOYEE_SELECT, toNewEmployeeColumns, toStoredEmployee } from './team-record-mapper';
import { resourcesOf } from './tenant-ownership';

import type { BookableResourceId, BookingLocationId } from '../../domain/models/ids';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type {
  EmployeeChange,
  EmployeeMove,
  EmployeeMoveOutcome,
  EmployeeSaveOutcome,
  EmployeeSetUp,
  EmployeeWriteError,
  StoredEmployee,
  TeamRepository,
} from '../../domain/ports/team.repository';
import type { Instant } from '../../domain/time/instant';

const failures = createPersistenceFailures({
  module: 'booking.persistence',
  code: CODES.persistenceFailed,
  subject: 'Employee calendar',
});

const calendarsOf = (scope: BookingScope, source?: Parameters<typeof resourcesOf>[1]) =>
  resourcesOf(scope, source)
    .where({ type: 'employee', isActive: true })
    .where((resource) => resource.assignedActorId.isNotNull());

function readOne(
  record: Parameters<typeof toStoredEmployee>[0] | null,
): AppResult<StoredEmployee | null, InfrastructureAppError> {
  return record === null ? ok(null) : toStoredEmployee(record);
}

export class PrismaTeamRepository implements TeamRepository {
  listAt(
    scope: BookingScope,
    locationId: BookingLocationId,
    limit: number,
  ): AppResultAsync<
    { readonly members: readonly StoredEmployee[]; readonly isTruncated: boolean },
    InfrastructureAppError
  > {
    return fromThrowableAsync(
      async () =>
        calendarsOf(scope)
          .where({ locationId })
          .select(...EMPLOYEE_SELECT)
          .orderBy([(resource) => resource.name.asc(), (resource) => resource.id.asc()])
          .limit(limit + 1)
          .all(),
      failures.infraOnly('listTeam'),
    ).andThen((records) =>
      combine(records.slice(0, limit).map(toStoredEmployee)).map((members) => ({
        members,
        isTruncated: records.length > limit,
      })),
    );
  }

  listVisiting(
    scope: BookingScope,
    locationId: BookingLocationId,
    limit: number,
  ): AppResultAsync<
    { readonly members: readonly StoredEmployee[]; readonly isTruncated: boolean },
    InfrastructureAppError
  > {
    return fromThrowableAsync(
      async () =>
        calendarsOf(scope)
          .where((resource) => resource.locationId.neq(locationId))
          .where((resource) => resource.coverage.isNotNull())
          .select(...EMPLOYEE_SELECT)
          .orderBy([(resource) => resource.name.asc(), (resource) => resource.id.asc()])
          .limit(limit + 1)
          .all(),
      failures.infraOnly('listVisiting'),
    ).andThen((records) =>
      combine(records.slice(0, limit).map(toStoredEmployee)).map((members) => {
        const matching = members.filter((member) => isSentTo(member, locationId));
        return {
          members: matching.slice(0, limit),
          isTruncated: records.length > limit || matching.length > limit,
        };
      }),
    );
  }

  findActorIdsIn(
    scope: BookingScope,
    actorIds: readonly ActorId[],
  ): AppResultAsync<ReadonlySet<ActorId>, InfrastructureAppError> {
    if (actorIds.length === 0) {
      return okAsync(new Set());
    }
    return fromThrowableAsync(async () => {
      const rows = await calendarsOf(scope)
        .where((resource) => resource.assignedActorId.in([...actorIds]))
        .select('assignedActorId')
        .limit(actorIds.length)
        .all();
      return new Set(
        rows
          .map((row) => row.assignedActorId)
          .filter(isDefined)
          .map(toActorId),
      );
    }, failures.infraOnly('findActorIdsIn'));
  }

  findById(
    scope: BookingScope,
    id: BookableResourceId,
  ): AppResultAsync<StoredEmployee | null, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        calendarsOf(scope)
          .where({ id })
          .select(...EMPLOYEE_SELECT)
          .first(),
      failures.infraOnly('findEmployee'),
    ).andThen(readOne);
  }

  findOfActor(
    scope: BookingScope,
    actorId: ActorId,
  ): AppResultAsync<StoredEmployee | null, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        calendarsOf(scope)
          .where({ assignedActorId: actorId })
          .select(...EMPLOYEE_SELECT)
          .orderBy((resource) => resource.id.asc())
          .first(),
      failures.infraOnly('findEmployeeOfActor'),
    ).andThen(readOne);
  }

  create(
    scope: BookingScope,
    setUp: EmployeeSetUp,
    now: Instant,
  ): AppResultAsync<StoredEmployee, ConflictAppError | InfrastructureAppError> {
    const { notice = [], ...employee } = setUp;
    const id = randomUUID();
    const stamp = toRecordInstant(now);
    return fromThrowableAsync(
      () =>
        retryTransient(() =>
          db.transaction(async (tx) => {
            await advisoryLock(tx, `booking-team:${scope.websiteId}:${employee.actorId}`);
            const existing = await calendarsOf(scope, tx)
              .where({ assignedActorId: employee.actorId })
              .select('id')
              .first();
            if (existing !== null) {
              return false;
            }
            await tx.orm.public.BookableResource.select('id').create({
              id,
              tenantId: scope.tenantId,
              websiteId: scope.websiteId,
              ...toNewEmployeeColumns(employee),
              createdAt: stamp,
              updatedAt: stamp,
            });
            await writeCalendarNotice(
              { tx, scope, now },
              {
                resourceId: toBookableResourceId(id),
                locationId: employee.locationId,
                parts: notice,
              },
            );
            return true;
          }),
        ),
      failures.infraOnly('createEmployee'),
    ).andThen((isCreated) =>
      isCreated
        ? okAsync({ ...employee, id: toBookableResourceId(id), updatedAt: now })
        : errAsync(employeeAlreadySetUp()),
    );
  }

  save(
    scope: BookingScope,
    change: EmployeeChange,
  ): AppResultAsync<EmployeeSaveOutcome, EmployeeWriteError> {
    return fromThrowableAsync(
      () => writeEmployeeChange(scope, change),
      failures.infraOnly('saveEmployee'),
    ).andThen((outcome) =>
      outcome.kind === 'done' ? okAsync(outcome.value) : errAsync(outcome.refusal),
    );
  }

  move(
    scope: BookingScope,
    change: EmployeeMove,
  ): AppResultAsync<EmployeeMoveOutcome, EmployeeWriteError> {
    return fromThrowableAsync(
      () => writeEmployeeMove(scope, change),
      failures.infraOnly('moveEmployee'),
    ).andThen((outcome) =>
      outcome.kind === 'done' ? okAsync(outcome.value) : errAsync(outcome.refusal),
    );
  }
}

export const prismaTeamRepository = new PrismaTeamRepository();
