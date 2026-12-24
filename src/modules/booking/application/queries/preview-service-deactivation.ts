import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { formatInstantInZone } from '../../domain/time/instant-format';
import { locationsOfBookings } from '../services/booking-zones';
import { currentInstant } from '../services/clock-instant';
import { loadServiceAtLocation } from '../services/load-service-at-location';
import { findServiceBookings, parseScope } from '../services/service-impact';

import type { Booking } from '../../domain/models/booking';
import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { TimeZone } from '../../domain/time/time-zone';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { PreviewServiceDeactivationInput } from '../contracts/service-inputs';
import type { DeactivationImpactView, ServiceBookingView } from '../contracts/service-views';

export type PreviewServiceDeactivationError =
  BookingAccessError | ValidationAppError | NotFoundAppError | InfrastructureAppError;

export class PreviewServiceDeactivation {
  constructor(private readonly deps: ServiceAdminDependencies) {}

  execute(
    input: PreviewServiceDeactivationInput,
  ): AppResultAsync<DeactivationImpactView, PreviewServiceDeactivationError> {
    const now = currentInstant(this.deps.clock);

    return this.deps.access
      .authorizeWebsite('booking.configure', input.websiteId)
      .andThen(({ scope }) =>
        parseScope(input.scope).asyncAndThen((closing) =>
          loadServiceAtLocation(this.deps, scope, input).andThen(({ service, location }) =>
            findServiceBookings(this.deps, {
              scope,
              serviceId: service.id,
              locationId: location.id,
              closing,
              now,
            }).andThen(({ stored, isTruncated }) =>
              locationsOfBookings(this.deps, scope, stored).map((places) => ({
                scope: closing,
                locationCount: closing === 'location' ? 1 : service.locations.length,
                futureBookingCount: stored.length,
                bookings: stored.flatMap(({ booking }) => {
                  const place = places.get(booking.locationId);
                  return place === undefined ? [] : [toServiceBookingView(booking, place.zone)];
                }),
                isTruncated,
              })),
            ),
          ),
        ),
      );
  }
}

/** A booking as the review lists it: where and when, on its location's clock. Nothing about the person. */
function toServiceBookingView(booking: Booking, zone: TimeZone): ServiceBookingView {
  return {
    bookingId: booking.id,
    locationId: booking.locationId,
    timeZone: zone,
    start: formatInstantInZone(booking.start, zone),
    end: formatInstantInZone(booking.end, zone),
  };
}
