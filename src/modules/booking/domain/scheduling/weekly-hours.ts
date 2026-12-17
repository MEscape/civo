import { isDefined } from '@lib/utils';

import { firstInstantReading } from '../time/local-time-resolution';
import { createInterval, mergeIntervals, subtractIntervals } from '../time/time-interval';
import { MINUTES_PER_DAY } from '../time/time-of-day';

import type { LocalDate, Weekday } from '../time/local-date';
import type { TimeInterval } from '../time/time-interval';
import type { TimeZone } from '../time/time-zone';

export interface TimeRange {
  readonly startMinute: number;
  readonly endMinute: number;
}

export function createTimeRange(startMinute: number, endMinute: number): TimeRange | null {
  const isValid =
    Number.isInteger(startMinute) &&
    Number.isInteger(endMinute) &&
    startMinute >= 0 &&
    startMinute < endMinute &&
    endMinute <= MINUTES_PER_DAY;
  return isValid ? { startMinute, endMinute } : null;
}

export interface DaySchedule {
  readonly ranges: readonly TimeRange[];
  readonly breaks: readonly TimeRange[];
}

export type WeeklyHours = Readonly<Record<Weekday, DaySchedule>>;

export const CLOSED_DAY: DaySchedule = { ranges: [], breaks: [] };

// eslint-disable-next-line no-magic-numbers -- ISO 8601 weekday numbers
export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];

function toIntervals(
  ranges: readonly TimeRange[],
  date: LocalDate,
  zone: TimeZone,
): TimeInterval[] {
  return mergeIntervals(
    ranges
      .map((range) =>
        createInterval(
          firstInstantReading(date, range.startMinute, zone),
          firstInstantReading(date, range.endMinute, zone),
        ),
      )
      .filter(isDefined),
  );
}

export function windowsForDate(
  schedule: DaySchedule,
  date: LocalDate,
  zone: TimeZone,
): TimeInterval[] {
  return subtractIntervals(
    toIntervals(schedule.ranges, date, zone),
    toIntervals(schedule.breaks, date, zone),
  );
}
