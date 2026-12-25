import {
  calendarDateOf,
  isDateOnly,
} from '../../../application/contracts/component-platform-constraints';

interface ContentDateFormatters {
  readonly calendarDate: (value: string, options?: Intl.DateTimeFormatOptions) => string;
  readonly date: (value: string, options?: Intl.DateTimeFormatOptions) => string;
}

interface ContentDateTimeFormatters {
  readonly calendarDate: (value: string, options?: Intl.DateTimeFormatOptions) => string;
  readonly dateTime: (value: string) => string;
}

/**
 * Formats a canonical content instant for display. Date-only source values
 * (midnight UTC) are formatted as calendar dates so they never shift a day in
 * UTC-negative visitor time zones.
 */
export function formatContentDate(
  instant: string,
  fmt: ContentDateFormatters,
  options: Intl.DateTimeFormatOptions,
): string {
  return isDateOnly(instant)
    ? fmt.calendarDate(calendarDateOf(instant), options)
    : fmt.date(instant, options);
}

/**
 * Formats a canonical content instant with date and time when the source gave
 * a time of day, or as a calendar date when the source gave a date only.
 */
export function formatContentDateTime(instant: string, fmt: ContentDateTimeFormatters): string {
  return isDateOnly(instant) ? fmt.calendarDate(calendarDateOf(instant)) : fmt.dateTime(instant);
}
