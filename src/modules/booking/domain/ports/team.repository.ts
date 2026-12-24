import type { ActorId } from '@modules/auth';

import type { ConflictAppError, InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { BookingScope } from './booking.repository';
import type { ManagerChangePart } from '../models/employee-calendar';
import type { CoverageSpell } from '../models/employee-coverage';
import type {
  BookableResourceId,
  BookableServiceId,
  BookingId,
  BookingLocationId,
} from '../models/ids';
import type { AvailabilityPlan } from '../scheduling/availability-plan';
import type { Instant } from '../time/instant';

export interface StoredEmployee {
  readonly id: BookableResourceId;
  readonly actorId: ActorId;
  readonly name: string;
  readonly locationId: BookingLocationId;
  readonly skills: readonly string[];
  readonly isActive: boolean;
  readonly availability: AvailabilityPlan | null;
  readonly coverage: readonly CoverageSpell[];
  readonly updatedAt: Instant;
}

export type NewEmployee = Omit<StoredEmployee, 'id' | 'updatedAt'>;

export interface EmployeeSetUp extends NewEmployee {
  readonly notice?: readonly ManagerChangePart[];
}

export interface BookingWithdrawal {
  /** `upcoming`: every one that has not begun, found by the write itself: there are too many to list. */
  readonly bookingIds: readonly BookingId[] | 'upcoming';
  readonly actorId: ActorId;
}

/**
 * The upcoming bookings of the employee a change was judged on. The write refuses it as stale when
 * they were given another one since: nobody has looked at what the change does to that one.
 */
export interface ReviewedBookings {
  readonly ids: readonly BookingId[];
  /** The locations that were looked at. */
  readonly locationIds: readonly BookingLocationId[] | 'all';
}

export interface EmployeeChange {
  readonly stored: StoredEmployee;
  readonly expected: Instant;
  readonly now: Instant;
  readonly notice?: readonly ManagerChangePart[];
  readonly withdraw?: BookingWithdrawal;
  /** Absent when the change frees nobody's time, or when there were too many bookings to look at. */
  readonly reviewed?: ReviewedBookings;
}

export interface WithdrawnBooking {
  readonly bookingId: BookingId;
  readonly serviceId: BookableServiceId;
}

export interface EmployeeSaveOutcome {
  readonly saved: StoredEmployee;
  readonly withdrawn: readonly WithdrawnBooking[];
}

export interface EmployeeMove {
  readonly leave: {
    readonly stored: StoredEmployee;
    readonly expected: Instant;
    readonly withdraw: BookingWithdrawal;
    readonly reviewed?: ReviewedBookings;
  };
  readonly create: EmployeeSetUp;
  readonly now: Instant;
}

export interface EmployeeMoveOutcome {
  readonly left: StoredEmployee;
  readonly created: StoredEmployee;
  readonly withdrawn: readonly WithdrawnBooking[];
}

export type EmployeeWriteError = ConflictAppError | NotFoundAppError | InfrastructureAppError;

export interface TeamRepository {
  listAt(
    scope: BookingScope,
    locationId: BookingLocationId,
    limit: number,
  ): AppResultAsync<
    { readonly members: readonly StoredEmployee[]; readonly isTruncated: boolean },
    InfrastructureAppError
  >;

  listVisiting(
    scope: BookingScope,
    locationId: BookingLocationId,
    limit: number,
  ): AppResultAsync<
    { readonly members: readonly StoredEmployee[]; readonly isTruncated: boolean },
    InfrastructureAppError
  >;

  findActorIdsIn(
    scope: BookingScope,
    actorIds: readonly ActorId[],
  ): AppResultAsync<ReadonlySet<ActorId>, InfrastructureAppError>;

  findById(
    scope: BookingScope,
    id: BookableResourceId,
  ): AppResultAsync<StoredEmployee | null, InfrastructureAppError>;

  findOfActor(
    scope: BookingScope,
    actorId: ActorId,
  ): AppResultAsync<StoredEmployee | null, InfrastructureAppError>;

  create(
    scope: BookingScope,
    employee: EmployeeSetUp,
    now: Instant,
  ): AppResultAsync<StoredEmployee, ConflictAppError | InfrastructureAppError>;

  save(
    scope: BookingScope,
    change: EmployeeChange,
  ): AppResultAsync<EmployeeSaveOutcome, EmployeeWriteError>;

  move(
    scope: BookingScope,
    change: EmployeeMove,
  ): AppResultAsync<EmployeeMoveOutcome, EmployeeWriteError>;
}
