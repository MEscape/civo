import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { Result, errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { locationNotFound } from '../../domain/errors/booking-errors';
import { parseBookingLocationId } from '../../domain/models/ids';
import { toImpactView } from '../services/booking-impact';
import { currentInstant } from '../services/clock-instant';
import { findNewlyAffected } from '../services/location-impact';
import { parseLocationInput } from '../services/parse-location-input';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { LocationAdminDependencies } from '../booking-dependencies';
import type { PreviewLocationChangeInput } from '../contracts/location-inputs';
import type { BookingImpactView } from '../contracts/location-views';

export type PreviewLocationChangeError =
  BookingAccessError | ValidationAppError | NotFoundAppError | InfrastructureAppError;

export class PreviewLocationChange {
  constructor(private readonly deps: LocationAdminDependencies) {}

  execute(
    input: PreviewLocationChangeInput,
  ): AppResultAsync<BookingImpactView, PreviewLocationChangeError> {
    const { access, locations, clock } = this.deps;
    const now = currentInstant(clock);

    return access
      .authorizeWebsite('booking.configure', input.websiteId)
      .andThen(({ scope }) =>
        Result.combine([
          parseBookingLocationId(input.locationId),
          parseLocationInput(input.location),
        ]).asyncAndThen(([id, next]) =>
          locations.findById(scope, id).andThen((location) =>
            location === null
              ? errAsync(locationNotFound())
              : findNewlyAffected(this.deps, {
                  scope,
                  location,
                  nextPlan: next.openingHours,
                  nextZone: next.zone,
                  now,
                }),
          ),
        ),
      )
      .map(toImpactView);
  }
}
