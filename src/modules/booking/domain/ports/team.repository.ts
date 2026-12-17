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
  readonly bookingIds: readonly BookingId[];
  readonly actorId: ActorId;
}

export interface EmployeeChange {
  readonly stored: StoredEmployee;
  readonly expected: Instant;
  readonly now: Instant;
  readonly notice?: readonly ManagerChangePart[];
  readonly withdraw?: BookingWithdrawal;
}

export interface WithdrawnBooking {
  readonly bookingId: BookingId;
  readonly serviceId: BookableServiceId;
}

export interface EmployeeSaveOutcome {
  readonly saved: StoredEmployee;
  readonly withdrawnBookingIds: readonly WithdrawnBooking[];
}

export interface EmployeeMove {
  readonly leave: {
    readonly stored: StoredEmployee;
    readonly expected: Instant;
    readonly withdraw: BookingWithdrawal;
  };
  readonly create: EmployeeSetUp;
  readonly now: Instant;
}

export interface EmployeeMoveOutcome {
  readonly left: StoredEmployee;
  readonly created: StoredEmployee;
  readonly withdrawnBookingIds: readonly WithdrawnBooking[];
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
