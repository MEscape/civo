import { MINUTES_PER_DAY, MINUTES_PER_HOUR, timeOf } from './week/time';

/** `13:05` for minute 785 of a day; a minute outside the day wraps, which a preview of a few buffers never needs. */
export function clockText(minuteOfDay: number): string {
  return timeOf(((minuteOfDay % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY);
}

const EXAMPLE_START_HOUR = 13;

/** The start the preview draws its example appointment at, in minutes after midnight: 13:00. */
export const EXAMPLE_START_MINUTE = EXAMPLE_START_HOUR * MINUTES_PER_HOUR;
