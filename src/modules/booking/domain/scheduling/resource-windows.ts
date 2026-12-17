import { isWorkingAt } from '../models/employee-coverage';
import { addLocalDays } from '../time/local-date';
import { datesOf } from '../time/local-date-range';
import { startOfLocalDay } from '../time/local-time-resolution';
import { intersectIntervals, mergeIntervals } from '../time/time-interval';

import { availabilityOnRange } from './availability-plan';

import type { AvailabilityPlan } from './availability-plan';
import type { BookableResource } from '../models/bookable-resource';
import type { BookingLocationFacts } from '../ports/booking-location.repository';
import type { LocalDateRange } from '../time/local-date-range';
import type { TimeInterval } from '../time/time-interval';

/** When a resource can work over `window`: its own hours inside the place's, or the place's. */
export function workingWindows(
  availability: AvailabilityPlan | null,
  location: Pick<BookingLocationFacts, 'openingHours' | 'zone'>,
  window: LocalDateRange,
): TimeInterval[] {
  const locationWindows = availabilityOnRange(location.openingHours, window, location.zone);
  return availability === null
    ? locationWindows
    : intersectIntervals(availabilityOnRange(availability, window, location.zone), locationWindows);
}

/**
 * When a resource can work at the location over `window`: `workingWindows`, intersected with the
 * local days the resource is working at `location.id` (accounting for employee coverage spells).
 */
export function workingWindowsOf(
  resource: Pick<BookableResource, 'availability' | 'locationId' | 'coverage'>,
  location: Pick<BookingLocationFacts, 'id' | 'openingHours' | 'zone'>,
  window: LocalDateRange,
): TimeInterval[] {
  const windows = workingWindows(resource.availability, location, window);
  if (resource.coverage.length === 0) {
    return windows;
  }
  const days = datesOf(window)
    .filter((date) => isWorkingAt(resource, location.id, date))
    .map((date) => ({
      start: startOfLocalDay(date, location.zone),
      end: startOfLocalDay(addLocalDays(date, 1), location.zone),
    }));
  return intersectIntervals(windows, mergeIntervals(days));
}
