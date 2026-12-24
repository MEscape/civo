import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { Result, err, ok, okAsync } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';
import { invariant } from '@lib/utils';

import {
  BOOKING_VALIDATION_CODES as CODES,
  fieldValidationFailed,
} from '../../domain/errors/booking-errors';
import { BOOKING_STATUSES } from '../../domain/models/booking';
import {
  parseBookableResourceId,
  parseBookableServiceId,
  parseBookingLocationId,
} from '../../domain/models/ids';
import { asInstant } from '../../domain/time/instant';
import { addLocalDays, formatLocalDate } from '../../domain/time/local-date';
import { startOfLocalDay } from '../../domain/time/local-time-resolution';
import { createInterval } from '../../domain/time/time-interval';
import { localDateOf, parseTimeZone } from '../../domain/time/time-zone';
import { MAX_LOCATIONS_NAMED } from '../booking-limits';
import { toBookingView } from '../booking-view-mappers';

import { locationsOfBookings } from './booking-zones';
import { parseDateRange } from './request-parsing';

import type { BookingStatus } from '../../domain/models/booking';
import type { BookingLocationId } from '../../domain/models/ids';
import type {
  BookingStateCountQuery,
  BookingScope,
  StoredBooking,
} from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { LocalDateRange } from '../../domain/time/local-date-range';
import type { TimeInterval } from '../../domain/time/time-interval';
import type { TimeZone } from '../../domain/time/time-zone';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { BookingFilterInput, BookingListState } from '../contracts/booking-inputs';
import type { BookingStateCountsView, BookingView } from '../contracts/booking-views';

type Reads = Pick<EmployeeAreaDependencies, 'bookings' | 'locationAdmin' | 'locations'>;

export interface BookingFilter {
  readonly days: LocalDateRange;
  readonly query: BookingStateCountQuery;
  readonly statuses: readonly BookingStatus[];
  readonly assignment?: 'open' | 'assigned';
}

const parsedUtc = parseTimeZone('UTC');
invariant(parsedUtc !== null, 'UTC time zone must be supported by Intl runtime.');
const UTC_ZONE: TimeZone = parsedUtc;

function selectionOf(
  state: BookingListState | undefined,
): Pick<BookingFilter, 'statuses' | 'assignment'> {
  if (state === undefined) {
    return { statuses: BOOKING_STATUSES };
  }
  return state === 'open' || state === 'assigned'
    ? { statuses: ['confirmed'], assignment: state }
    : { statuses: [state] };
}

function parseOptional<T>(
  raw: string | undefined,
  parser: (text: string) => AppResult<T, ValidationAppError>,
): AppResult<T | undefined, ValidationAppError> {
  return raw === undefined ? ok(undefined) : parser(raw);
}

function parseIds(
  input: BookingFilterInput,
): AppResult<
  Pick<BookingStateCountQuery, 'locationId' | 'serviceId' | 'resourceId'>,
  ValidationAppError
> {
  return Result.combine([
    parseOptional(input.locationId, parseBookingLocationId),
    parseOptional(input.serviceId, parseBookableServiceId),
    parseOptional(input.resourceId, parseBookableResourceId),
  ]).map(([locationId, serviceId, resourceId]) => ({
    ...(locationId === undefined ? {} : { locationId }),
    ...(serviceId === undefined ? {} : { serviceId }),
    ...(resourceId === undefined ? {} : { resourceId }),
  }));
}

/** The clocks a day is read on: the chosen location's, or those of every location that is named. */
function loadZones(
  deps: Reads,
  scope: BookingScope,
  locationId: BookingLocationId | undefined,
): AppResultAsync<readonly [TimeZone, ...TimeZone[]], InfrastructureAppError> {
  const chosen =
    locationId === undefined ? okAsync(null) : deps.locations.findById(scope, locationId);
  return chosen.andThen((location) =>
    location === null
      ? deps.locationAdmin
          .listNames(scope, MAX_LOCATIONS_NAMED)
          .map(({ locations: [first, ...rest] }): readonly [TimeZone, ...TimeZone[]] =>
            first === undefined ? [UTC_ZONE] : [first.zone, ...rest.map(({ zone }) => zone)],
          )
      : okAsync([location.zone] as const),
  );
}

function spanOf(
  days: LocalDateRange,
  zones: readonly TimeZone[],
): AppResult<TimeInterval, ValidationAppError> {
  const starts = zones.map((zone) => startOfLocalDay(days.from, zone));
  const ends = zones.map((zone) => startOfLocalDay(addLocalDays(days.to, 1), zone));
  const span = createInterval(asInstant(Math.min(...starts)), asInstant(Math.max(...ends)));
  return span === null ? err(fieldValidationFailed('to', CODES.dateRangeInvalid)) : ok(span);
}

export function resolveBookingFilter(
  deps: Reads,
  scope: BookingScope,
  request: { readonly input: BookingFilterInput; readonly now: Instant; readonly maxDays: number },
): AppResultAsync<BookingFilter, ValidationAppError | InfrastructureAppError> {
  const { input, now, maxDays } = request;
  return parseIds(input).asyncAndThen((ids) =>
    loadZones(deps, scope, ids.locationId).andThen((zones) => {
      const from = input.from ?? formatLocalDate(localDateOf(now, zones[0]));
      const reference = input.reference?.trim().toUpperCase();
      return parseDateRange({ from, to: input.to ?? from }, maxDays).andThen((days) =>
        spanOf(days, zones).map((span): BookingFilter => ({
          days,
          ...selectionOf(input.state),
          query: {
            span,
            ...ids,
            ...(input.customerEmail === undefined ? {} : { customerEmail: input.customerEmail }),
            ...(reference === undefined || reference === '' ? {} : { reference }),
          },
        })),
      );
    }),
  );
}

export function countsOf(
  deps: Reads,
  scope: BookingScope,
  query: BookingStateCountQuery,
): AppResultAsync<BookingStateCountsView, InfrastructureAppError> {
  return deps.bookings.countByState(scope, query).map(({ byStatus, openConfirmed }) => {
    const of = (status: BookingStatus) => byStatus[status] ?? 0;
    return {
      all: BOOKING_STATUSES.reduce((sum, status) => sum + of(status), 0),
      open: openConfirmed,
      assigned: of('confirmed') - openConfirmed,
      held: of('held'),
      completed: of('completed'),
      cancelled: of('cancelled'),
      no_show: of('no_show'),
      expired: of('expired'),
    };
  });
}

/** The bookings as a manager sees them, each on the clock of its location. */
export function loadViews(
  deps: Reads,
  scope: BookingScope,
  {
    stored,
    withCustomer,
  }: { readonly stored: readonly StoredBooking[]; readonly withCustomer: boolean },
): AppResultAsync<BookingView[], NotFoundAppError | InfrastructureAppError> {
  return locationsOfBookings(deps, scope, stored).map((places) =>
    stored.flatMap((one) => {
      const place = places.get(one.booking.locationId);
      if (place === undefined) {
        return [];
      }
      const full = toBookingView(one, place.zone, scope.websiteId);
      return [withCustomer ? full : { ...full, customer: null }];
    }),
  );
}

export const daysView = (days: LocalDateRange) => ({
  from: formatLocalDate(days.from),
  to: formatLocalDate(days.to),
});
