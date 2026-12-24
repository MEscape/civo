import { MS_PER_DAY, MS_PER_MINUTE } from '@lib/utils';

import { parseBookingLocationId } from '../../domain/models/ids';
import { asInstant } from '../../domain/time/instant';
import { formatLocalDate, parseLocalDate } from '../../domain/time/local-date';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR } from '../../domain/time/time-of-day';
import { wallClockOf } from '../../domain/time/time-zone';

import type { Booking } from '../../domain/models/booking';
import type { BookingLocationId } from '../../domain/models/ids';
import type { LocalDate } from '../../domain/time/local-date';
import type { TimeInterval } from '../../domain/time/time-interval';
import type { TimeZone } from '../../domain/time/time-zone';
import type { GetOpenBookingsInput, PartOfDay } from '../contracts/employee-inputs';

/** What narrows the open bookings, read: absent fields narrow nothing. */
export interface OpenFilter {
  readonly date: LocalDate | undefined;
  readonly locationId: BookingLocationId | undefined;
  readonly partOfDay: PartOfDay | undefined;
}

const MIDDAY = MINUTES_PER_DAY / 2;

/** The filters as the rules read them; `null` when the date or the location is not one. */
export function parseOpenFilter(input: GetOpenBookingsInput): OpenFilter | null {
  const date = input.date === undefined ? undefined : parseLocalDate(input.date);
  const locationId =
    input.locationId === undefined ? undefined : parseBookingLocationId(input.locationId);
  if (date === null || locationId?.isErr() === true) {
    return null;
  }
  return { date, locationId: locationId?.unwrapOr(undefined), partOfDay: input.partOfDay };
}

/** The furthest a zone's clock is ahead of UTC and behind it, in hours. */
const HOURS_AHEAD = 14;
const HOURS_BEHIND = 12;
const MS_PER_HOUR = MINUTES_PER_HOUR * MS_PER_MINUTE;

/** Every instant that belongs to the day `date` somewhere on earth: what to read before `isOnDay` decides. */
export function startsOnDay({ year, month, day }: LocalDate): TimeInterval {
  const midnight = Date.UTC(year, month - 1, day);
  return {
    start: asInstant(midnight - HOURS_AHEAD * MS_PER_HOUR),
    end: asInstant(midnight + MS_PER_DAY + HOURS_BEHIND * MS_PER_HOUR),
  };
}

/**
 * Whether a booking starts on the filter's day and in its part of the day, both on the clock of the
 * booking's own location (a morning is a morning where the citizen is).
 */
export function isOnDay(booking: Booking, zone: TimeZone, filter: OpenFilter): boolean {
  const start = wallClockOf(booking.start, zone);
  const isDay =
    filter.date === undefined || formatLocalDate(start.date) === formatLocalDate(filter.date);
  const isPart =
    filter.partOfDay === undefined ||
    (filter.partOfDay === 'morning') === start.minuteOfDay < MIDDAY;
  return isDay && isPart;
}
