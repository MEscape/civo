import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';
import { MS_PER_DAY } from '@lib/utils';

import { findAffectedBookings } from '../../domain/impact/find-affected-bookings';
import { availabilityOnRange } from '../../domain/scheduling/availability-plan';
import { asInstant } from '../../domain/time/instant';
import { formatInstantInZone } from '../../domain/time/instant-format';
import { localDateOf } from '../../domain/time/time-zone';
import { FUTURE_BOOKINGS_DAYS, MAX_IMPACT_BOOKINGS } from '../booking-limits';

import type { BookingLocationId } from '../../domain/models/ids';
import type { BookingRepository, BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { AvailabilityPlan } from '../../domain/scheduling/availability-plan';
import type { Instant } from '../../domain/time/instant';
import type { TimeInterval } from '../../domain/time/time-interval';
import type { TimeZone } from '../../domain/time/time-zone';
import type { LocationImpactView } from '../contracts/location-views';

export interface LocationBookingReads {
  readonly bookings: Pick<BookingRepository, 'list' | 'count' | 'listBlocking'>;
}

const aheadSpan = (from: Instant, days: number): TimeInterval => ({
  start: from,
  end: asInstant(from + days * MS_PER_DAY),
});

export interface FutureBookingsQuery {
  readonly scope: BookingScope;
  readonly locationId: BookingLocationId;
  readonly now: Instant;
}

/** Confirmed bookings at a location that have not started yet (for overview counts). */
export function countFutureBookings(
  deps: Pick<LocationBookingReads, 'bookings'>,
  { scope, locationId, now }: FutureBookingsQuery,
): AppResultAsync<number, InfrastructureAppError> {
  return deps.bookings.count(scope, {
    span: aheadSpan(now, FUTURE_BOOKINGS_DAYS),
    statuses: ['confirmed'],
    locationId,
    limit: 1,
    offset: 0,
  });
}

/** True when any confirmed booking or unexpired hold is live at the location from `now` onward. */
export function hasFutureLiveBookings(
  deps: LocationBookingReads,
  { scope, locationId, now }: FutureBookingsQuery,
): AppResultAsync<boolean, InfrastructureAppError> {
  return deps.bookings
    .listBlocking(scope, {
      span: aheadSpan(now, FUTURE_BOOKINGS_DAYS),
      now,
      locationId,
      limit: 1,
    })
    .map(({ bookings }) => bookings.length > 0);
}

/**
 * Future bookings that `nextPlan` / `nextZone` would newly leave outside opening hours.
 * Computes availability strictly over the local date span covered by the loaded bookings so
 * bookings beyond 366 days are never silently skipped while avoiding unnecessary calendar work.
 */
export function findNewlyAffected(
  deps: Pick<LocationBookingReads, 'bookings'>,
  request: {
    readonly scope: BookingScope;
    readonly location: StoredLocation;
    readonly nextPlan: AvailabilityPlan;
    readonly nextZone: TimeZone;
    readonly now: Instant;
  },
): AppResultAsync<LocationImpactView, InfrastructureAppError> {
  const { scope, location, nextPlan, nextZone, now } = request;
  const ahead = aheadSpan(now, FUTURE_BOOKINGS_DAYS);

  return deps.bookings
    .list(scope, {
      span: ahead,
      statuses: ['confirmed', 'held'],
      locationId: location.id,
      limit: MAX_IMPACT_BOOKINGS + 1,
      offset: 0,
    })
    .map((found) => {
      const stored = found.slice(0, MAX_IMPACT_BOOKINGS);
      const bookings = stored.map(({ booking }) => booking);
      if (bookings.length === 0) {
        return { affected: [], isTruncated: found.length > MAX_IMPACT_BOOKINGS };
      }

      const earliest = asInstant(Math.min(...bookings.map((b) => b.start)));
      const latest = asInstant(Math.max(...bookings.map((b) => b.end)));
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
        outsideWith(location.openingHours, location.zone).map((a) => a.bookingId),
      );
      const byId = new Map(bookings.map((booking) => [booking.id, booking]));

      return {
        isTruncated: found.length > MAX_IMPACT_BOOKINGS,
        affected: outsideWith(nextPlan, nextZone).flatMap(({ bookingId, reason }) => {
          const booking = byId.get(bookingId);
          return booking === undefined || alreadyOutside.has(bookingId)
            ? []
            : [
                {
                  bookingId,
                  serviceId: booking.serviceId,
                  timeZone: location.zone,
                  start: formatInstantInZone(booking.start, location.zone),
                  end: formatInstantInZone(booking.end, location.zone),
                  reason,
                },
              ];
        }),
      };
    });
}
