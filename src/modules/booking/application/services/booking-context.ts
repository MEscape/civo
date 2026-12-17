import type { InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import { ResultAsync, err, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import {
  bookingNotFound,
  locationNotFound,
  serviceNotFound,
} from '../../domain/errors/booking-errors';
import { serviceAtLocation } from '../../domain/models/service-at-location';
import { serviceAsBooked } from '../../domain/models/service-snapshot';

import type { BookableService } from '../../domain/models/bookable-service';
import type { BookingId } from '../../domain/models/ids';
import type { BookingLocationFacts } from '../../domain/ports/booking-location.repository';
import type { BookingScope, StoredBooking } from '../../domain/ports/booking.repository';
import type { BookingDependencies, BookingFlowDependencies } from '../booking-dependencies';

type Reads = Pick<
  BookingDependencies | BookingFlowDependencies,
  'bookings' | 'services' | 'locations'
>;

export interface BookingContext {
  readonly stored: StoredBooking;
  readonly service: BookableService;
  readonly location: BookingLocationFacts;
}

export type BookingContextError = NotFoundAppError | InfrastructureAppError;

export function withContext(
  deps: Pick<Reads, 'services' | 'locations'>,
  scope: BookingScope,
  stored: StoredBooking,
): AppResultAsync<BookingContext, BookingContextError> {
  return ResultAsync.combine([
    deps.services.findById(scope, stored.booking.serviceId),
    deps.locations.findById(scope, stored.booking.locationId),
  ] as const).andThen(([service, location]) => {
    if (service === null) {
      return err(serviceNotFound());
    }
    if (location === null) {
      return err(locationNotFound());
    }
    return ok({
      stored,
      service: serviceAsBooked(
        serviceAtLocation(service, stored.booking.locationId),
        stored.placement.snapshot,
      ),
      location,
    });
  });
}

export function requireBooking(
  deps: Pick<Reads, 'bookings'>,
  scope: BookingScope,
  id: BookingId,
): AppResultAsync<StoredBooking, BookingContextError> {
  return deps.bookings
    .findById(scope, id)
    .andThen((found) => (found === null ? err(bookingNotFound()) : ok(found)));
}
