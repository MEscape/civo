import { startOfDay } from '@lib/utils';
import type { DateInput } from '@lib/utils';

/**
 * When a list is selected. Timed records compare against UTC instants (`now` and `todayStart`);
 * date-only records (midnight UTC) compare against the calendar day (`todayDate`) in the display
 * time zone so they stay listed for their exact local calendar day in every time zone.
 */
export interface SelectionMoment {
  readonly now: string;
  /** Start of the current calendar day in the display time zone, as a UTC instant. */
  readonly todayStart: string;
  /** Current calendar day (`YYYY-MM-DD`) in the display time zone. */
  readonly todayDate: string;
}

const DATE_ONLY_SUFFIX = 'T00:00:00.000Z';
const CALENDAR_DATE_LENGTH = 10;
const YEAR_DIGITS = 4;
const DAY_MONTH_DIGITS = 2;

function calendarDateInZone(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${read('year').padStart(YEAR_DIGITS, '0')}-${read('month').padStart(DAY_MONTH_DIGITS, '0')}-${read('day').padStart(DAY_MONTH_DIGITS, '0')}`;
}

/** Builds a selection moment from an injected clock instant and display time zone. */
export function selectionMomentAt(now: DateInput, timeZone: string): SelectionMoment {
  const instant = now instanceof Date ? now : new Date(now);
  return {
    now: instant.toISOString(),
    todayStart: startOfDay(instant, timeZone).toISOString(),
    todayDate: calendarDateInZone(instant, timeZone),
  };
}

/** A source date without a time of day arrives as midnight UTC (see `normalize-instants.ts`). */
export function isDateOnly(instant: string): boolean {
  return instant.endsWith(DATE_ONLY_SUFFIX);
}

/** The `YYYY-MM-DD` date prefix of a canonical UTC instant. */
export function calendarDateOf(instant: string): string {
  return instant.slice(0, CALENDAR_DATE_LENGTH);
}

/** Whether something ending at `end` is over. An end given as a date includes that whole local day. */
export function isOver(end: string, at: SelectionMoment): boolean {
  return isDateOnly(end) ? calendarDateOf(end) < at.todayDate : end < at.now;
}

/** Whether something at `instant` is on or after today in the display time zone. */
export function isOnOrAfterToday(instant: string, at: SelectionMoment): boolean {
  return isDateOnly(instant) ? calendarDateOf(instant) >= at.todayDate : instant >= at.todayStart;
}

/** Whether something starting at `start` has begun. A start given as a date begins at local midnight. */
export function hasStarted(start: string, at: SelectionMoment): boolean {
  return isDateOnly(start) ? calendarDateOf(start) <= at.todayDate : start <= at.now;
}
