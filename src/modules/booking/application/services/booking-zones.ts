import type { InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { unique } from '@lib/utils';

import { locationNotFound } from '../../domain/errors/booking-errors';

import type { BookingLocationId } from '../../domain/models/ids';
import type { BookingLocationFacts } from '../../domain/ports/booking-location.repository';
import type { BookingScope, StoredBooking } from '../../domain/ports/booking.repository';
import type { BookingDependencies } from '../booking-dependencies';

export function locationsOfBookings(
  deps: { readonly locations: Pick<BookingDependencies['locations'], 'findByIds'> },
  scope: BookingScope,
  bookings: readonly StoredBooking[],
): AppResultAsync<
  ReadonlyMap<BookingLocationId, BookingLocationFacts>,
  NotFoundAppError | InfrastructureAppError
> {
  const ids = unique(bookings.map(({ booking }) => booking.locationId));
  return deps.locations
    .findByIds(scope, ids)
    .andThen((found) => (found.size < ids.length ? err(locationNotFound()) : ok(found)));
}
