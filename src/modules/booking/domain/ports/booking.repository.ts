import type { ActorId, TenantId } from '@modules/auth';

import type { ConflictAppError, InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { AssignmentNotice } from '../models/actor-message';
import type { Booking, BookingStatus } from '../models/booking';
import type {
  BookableResourceId,
  BookableServiceId,
  BookingId,
  BookingLocationId,
  WebsiteId,
} from '../models/ids';
import type { ServiceSnapshot } from '../models/service-snapshot';
import type { Instant } from '../time/instant';
import type { TimeInterval } from '../time/time-interval';

export interface BookingScope {
  readonly tenantId: TenantId;
  readonly websiteId: WebsiteId;
}

export interface BookingPlacement {
  readonly reference: string;
  readonly participants: number;
  readonly sessionKey: string;
  readonly sessionCapacity: number;
  readonly snapshot: ServiceSnapshot | null;
  readonly locale?: string;
}

export interface StoredBooking {
  readonly tenantId: TenantId;
  readonly booking: Booking;
  readonly placement: BookingPlacement;
}

export type NewBooking = Omit<StoredBooking, 'tenantId'>;

export interface BookingCreation extends NewBooking, Pick<BookingChange, 'notices' | 'actorId'> {}

export type BookingVersion = Pick<Booking, 'status' | 'updatedAt'>;

export interface BookingListQuery {
  readonly span: TimeInterval;
  readonly statuses: readonly BookingStatus[];
  readonly locationId?: BookingLocationId;
  readonly serviceId?: BookableServiceId;
  readonly resourceId?: BookableResourceId;
  readonly assignedActorId?: ActorId;
  readonly customerEmail?: string;
  readonly reference?: string;
  readonly assignment?: 'open' | 'assigned';
  readonly limit: number;
  readonly offset?: number;
}

export type BookingCountQuery = Omit<BookingListQuery, 'limit' | 'offset'>;

export type BookingStateCountQuery = Omit<BookingCountQuery, 'statuses' | 'assignment'>;

export interface BookingStateCounts {
  readonly byStatus: Readonly<Partial<Record<BookingStatus, number>>>;
  readonly openConfirmed: number;
}

export interface OpenBookingQuery {
  readonly now: Instant;
  readonly locationId?: BookingLocationId;
  /** Only bookings that start in it. */
  readonly startsIn?: TimeInterval;
  readonly limit: number;
}

export interface BlockingQuery {
  readonly span: TimeInterval;
  readonly now: Instant;
  readonly locationId?: BookingLocationId;
  readonly resourceIds?: readonly BookableResourceId[];
  readonly limit: number;
}

export interface BlockingBookings {
  readonly bookings: readonly StoredBooking[];
  readonly isComplete: boolean;
}

export interface BookingChange {
  readonly stored: NewBooking;
  readonly expected: BookingVersion;
  readonly now: Instant;
  readonly notices?: readonly AssignmentNotice[];
  readonly actorId?: ActorId;
  /** True when moving to a new time span that must re-verify open-pool employee capacity. */
  readonly reservesNewTime?: boolean;
}

export type BookingWriteError = ConflictAppError | NotFoundAppError | InfrastructureAppError;

export interface BookingRepository {
  findById(
    scope: BookingScope,
    id: BookingId,
  ): AppResultAsync<StoredBooking | null, InfrastructureAppError>;

  findByReference(
    scope: BookingScope,
    reference: string,
  ): AppResultAsync<StoredBooking | null, InfrastructureAppError>;

  listBlocking(
    scope: BookingScope,
    query: BlockingQuery,
  ): AppResultAsync<BlockingBookings, InfrastructureAppError>;

  list(
    scope: BookingScope,
    query: BookingListQuery,
  ): AppResultAsync<readonly StoredBooking[], InfrastructureAppError>;

  count(
    scope: BookingScope,
    query: BookingCountQuery,
  ): AppResultAsync<number, InfrastructureAppError>;

  countByState(
    scope: BookingScope,
    query: BookingStateCountQuery,
  ): AppResultAsync<BookingStateCounts, InfrastructureAppError>;

  countLiveByEmail(
    scope: BookingScope,
    email: string,
    now: Instant,
  ): AppResultAsync<number, InfrastructureAppError>;

  countLiveHolds(scope: BookingScope, now: Instant): AppResultAsync<number, InfrastructureAppError>;

  listOpen(
    scope: BookingScope,
    query: OpenBookingQuery,
  ): AppResultAsync<readonly StoredBooking[], InfrastructureAppError>;

  create(
    scope: BookingScope,
    stored: BookingCreation,
    now: Instant,
  ): AppResultAsync<StoredBooking, BookingWriteError>;

  save(
    scope: BookingScope,
    change: BookingChange,
  ): AppResultAsync<StoredBooking, BookingWriteError>;
}
