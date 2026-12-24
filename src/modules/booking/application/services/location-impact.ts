import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { findAffectedBookings } from '../../domain/impact/find-affected-bookings';
import { availabilityOnRange } from '../../domain/scheduling/availability-plan';
import { asInstant } from '../../domain/time/instant';
import { localDateOf } from '../../domain/time/time-zone';

import { listUpcoming, upcomingSpan } from './upcoming-bookings';

import type { BookingImpact } from './booking-impact';
import type { BookingLocationId } from '../../domain/models/ids';
import type { BookingRepository, BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { AvailabilityPlan } from '../../domain/scheduling/availability-plan';
import type { Instant } from '../../domain/time/instant';
import type { TimeZone } from '../../domain/time/time-zone';

/** True when any confirmed booking or unexpired hold is live at the location from `now` onward. */
export function hasFutureLiveBookings(
  deps: { readonly bookings: Pick<BookingRepository, 'listBlocking'> },
  request: {
    readonly scope: BookingScope;
    readonly locationId: BookingLocationId;
    readonly now: Instant;
  },
): AppResultAsync<boolean, InfrastructureAppError> {
  const { scope, locationId, now } = request;
  return deps.bookings
    .listBlocking(scope, { span: upcomingSpan(now), now, locationId, limit: 1 })
    .map(({ bookings }) => bookings.length > 0);
}

/**
 * Upcoming bookings that `nextPlan` / `nextZone` would newly leave outside opening hours. Works out
 * the availability only over the days the loaded bookings cover.
 */
export function findNewlyAffected(
  deps: { readonly bookings: Pick<BookingRepository, 'list'> },
  request: {
    readonly scope: BookingScope;
    readonly location: StoredLocation;
    readonly nextPlan: AvailabilityPlan;
    readonly nextZone: TimeZone;
    readonly now: Instant;
  },
): AppResultAsync<BookingImpact, InfrastructureAppError> {
  const { scope, location, nextPlan, nextZone, now } = request;

  return listUpcoming(deps, scope, {
    from: now,
    statuses: ['confirmed', 'held'],
    locationId: location.id,
  }).map(({ stored, isTruncated }) => {
    const bookings = stored.map(({ booking }) => booking);
    if (bookings.length === 0) {
      return { affected: [], isTruncated };
    }
    const earliest = asInstant(Math.min(...bookings.map((booking) => booking.start)));
    const latest = asInstant(Math.max(...bookings.map((booking) => booking.end)));
    const outsideWith = (plan: AvailabilityPlan, zone: TimeZone) =>
      findAffectedBookings({
        bookings,
        loss: {
          kind: 'opening-hours',
          locationId: location.id,
          remaining: availabilityOnRange(
            plan,
            { from: localDateOf(earliest, zone), to: localDateOf(latest, zone) },
            zone,
          ),
        },
        now,
      });
    const alreadyOutside = new Set(
      outsideWith(location.openingHours, location.zone).map(({ booking }) => booking.id),
    );
    return {
      affected: outsideWith(nextPlan, nextZone)
        .filter(({ booking }) => !alreadyOutside.has(booking.id))
        .map((found) => ({ ...found, zone: location.zone })),
      isTruncated,
    };
  });
}
