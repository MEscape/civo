import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { BookingScope } from './booking.repository';
import type { BookingLocationId } from '../models/ids';
import type { AvailabilityPlan } from '../scheduling/availability-plan';
import type { TimeZone } from '../time/time-zone';

export interface BookingLocationFacts {
  readonly id: BookingLocationId;
  readonly name: string;
  readonly address: string | null;
  readonly zone: TimeZone;
  readonly isActive: boolean;
  readonly openingHours: AvailabilityPlan;
}

export interface BookingLocationRepository {
  findById(
    scope: BookingScope,
    id: BookingLocationId,
  ): AppResultAsync<BookingLocationFacts | null, InfrastructureAppError>;

  findByIds(
    scope: BookingScope,
    ids: readonly BookingLocationId[],
  ): AppResultAsync<ReadonlyMap<BookingLocationId, BookingLocationFacts>, InfrastructureAppError>;
}
