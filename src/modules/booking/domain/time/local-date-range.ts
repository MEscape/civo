import { range } from '@lib/utils';

import { addLocalDays, daysBetween } from './local-date';

import type { LocalDate } from './local-date';

/** A span of local calendar days, both ends included; `to` is never before `from`. */
export interface LocalDateRange {
  readonly from: LocalDate;
  readonly to: LocalDate;
}

/** Every date of the range, earliest first. */
export function datesOf(dates: LocalDateRange): readonly LocalDate[] {
  return range(0, daysBetween(dates.from, dates.to) + 1).map((offset) =>
    addLocalDays(dates.from, offset),
  );
}
