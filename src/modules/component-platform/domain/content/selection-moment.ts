/**
 * When a list is selected. Both are canonical instants, so they compare with
 * a record's instants as text.
 */
export interface SelectionMoment {
  readonly now: string;
  /** Start of the current calendar day in the zone dates are displayed in. */
  readonly today: string;
}

const DATE_ONLY_SUFFIX = 'T00:00:00.000Z';

/** A source date without a time of day arrives as midnight UTC (see `normalize-instants.ts`). */
export function isDateOnly(instant: string): boolean {
  return instant.endsWith(DATE_ONLY_SUFFIX);
}

/** Whether something ending at `end` is over. An end given as a date includes that whole day. */
export function isOver(end: string, at: SelectionMoment): boolean {
  return end < (isDateOnly(end) ? at.today : at.now);
}
