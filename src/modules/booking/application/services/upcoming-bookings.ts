import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';
import { MS_PER_DAY } from '@lib/utils';

import { asInstant } from '../../domain/time/instant';
import { FUTURE_BOOKINGS_DAYS, MAX_IMPACT_BOOKINGS } from '../booking-limits';

import type {
  BookingListQuery,
  BookingRepository,
  BookingScope,
  StoredBooking,
} from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { TimeInterval } from '../../domain/time/time-interval';

/** Whose bookings: at a location, of a service, holding a resource; and from when they may start. */
export type UpcomingQuery = Pick<
  BookingListQuery,
  'statuses' | 'locationId' | 'serviceId' | 'resourceId'
> & { readonly from: Instant };

/** The whole stretch "that has not started yet" covers. */
export function upcomingSpan(from: Instant): TimeInterval {
  return { start: from, end: asInstant(from + FUTURE_BOOKINGS_DAYS * MS_PER_DAY) };
}

export function countUpcoming(
  deps: { readonly bookings: Pick<BookingRepository, 'count'> },
  scope: BookingScope,
  { from, ...which }: UpcomingQuery,
): AppResultAsync<number, InfrastructureAppError> {
  return deps.bookings.count(scope, { ...which, span: upcomingSpan(from) });
}

/** The bookings a change can reach, earliest first and at most one answer's worth. */
export function listUpcoming(
  deps: { readonly bookings: Pick<BookingRepository, 'list'> },
  scope: BookingScope,
  { from, ...which }: UpcomingQuery,
): AppResultAsync<
  { readonly stored: readonly StoredBooking[]; readonly isTruncated: boolean },
  InfrastructureAppError
> {
  return deps.bookings
    .list(scope, { ...which, span: upcomingSpan(from), limit: MAX_IMPACT_BOOKINGS + 1 })
    .map((found) => ({
      stored: found.slice(0, MAX_IMPACT_BOOKINGS),
      isTruncated: found.length > MAX_IMPACT_BOOKINGS,
    }));
}
