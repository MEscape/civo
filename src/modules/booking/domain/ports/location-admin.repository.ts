import type { ConflictAppError, InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { BookingScope } from './booking.repository';
import type { BookingLocationId } from '../models/ids';
import type { AvailabilityPlan } from '../scheduling/availability-plan';
import type { Instant } from '../time/instant';
import type { TimeZone } from '../time/time-zone';

export interface StoredLocation {
  readonly id: BookingLocationId;
  readonly name: string;
  readonly address: string | null;
  readonly zone: TimeZone;
  readonly isActive: boolean;
  readonly openingHours: AvailabilityPlan;
  readonly updatedAt: Instant;
}

export interface LocationSummaryRecord {
  readonly id: BookingLocationId;
  readonly name: string;
  readonly zone: TimeZone;
}

export type NewLocation = Omit<StoredLocation, 'id' | 'updatedAt'>;

export interface LocationListQuery {
  readonly search?: string | undefined;
  readonly isActive?: boolean | undefined;
  readonly limit: number;
  readonly offset: number;
}

export interface LocationChange {
  readonly stored: StoredLocation;
  readonly expected: Instant;
  readonly now: Instant;
}

export type LocationWriteError = ConflictAppError | NotFoundAppError | InfrastructureAppError;

export interface LocationAdminRepository {
  count(
    scope: BookingScope,
    query: LocationListQuery,
  ): AppResultAsync<number, InfrastructureAppError>;

  list(
    scope: BookingScope,
    query: LocationListQuery,
  ): AppResultAsync<readonly StoredLocation[], InfrastructureAppError>;

  /** Lightweight id/name/zone listing without deserializing `openingHours` JSON. */
  listNames(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<
    { readonly locations: readonly LocationSummaryRecord[]; readonly isTruncated: boolean },
    InfrastructureAppError
  >;

  findById(
    scope: BookingScope,
    id: BookingLocationId,
  ): AppResultAsync<StoredLocation | null, InfrastructureAppError>;

  findByIds(
    scope: BookingScope,
    ids: readonly BookingLocationId[],
  ): AppResultAsync<ReadonlyMap<BookingLocationId, StoredLocation>, InfrastructureAppError>;

  create(
    scope: BookingScope,
    location: NewLocation,
    now: Instant,
  ): AppResultAsync<StoredLocation, InfrastructureAppError>;

  save(
    scope: BookingScope,
    change: LocationChange,
  ): AppResultAsync<StoredLocation, LocationWriteError>;
}
