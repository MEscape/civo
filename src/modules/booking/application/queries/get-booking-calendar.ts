import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { MAX_CALENDAR_BOOKINGS, MAX_CALENDAR_DAYS } from '../booking-limits';
import { countsOf, daysView, loadViews, resolveBookingFilter } from '../services/booking-filter';
import { currentInstant } from '../services/clock-instant';
import { mayContactCustomers } from '../services/contact-access';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { GetBookingCalendarInput } from '../contracts/booking-inputs';
import type { BookingCalendarView } from '../contracts/booking-views';

export type GetBookingCalendarError =
  BookingAccessError | ValidationAppError | NotFoundAppError | InfrastructureAppError;

export class GetBookingCalendar {
  constructor(private readonly deps: EmployeeAreaDependencies) {}

  execute(
    input: GetBookingCalendarInput,
  ): AppResultAsync<BookingCalendarView, GetBookingCalendarError> {
    const { access, bookings } = this.deps;
    const now = currentInstant(this.deps.clock);

    return access
      .authorizeWebsite('booking.read', input.websiteId)
      .andThen(({ scope, websiteId }) =>
        mayContactCustomers(access, websiteId).andThen((withCustomer) =>
          resolveBookingFilter(this.deps, scope, {
            input: withCustomer ? input : { ...input, customerEmail: undefined },
            now,
            maxDays: MAX_CALENDAR_DAYS,
          }).andThen((filter) =>
            ResultAsync.combine([
              bookings.list(scope, {
                ...filter.query,
                statuses: filter.statuses,
                ...(filter.assignment === undefined ? {} : { assignment: filter.assignment }),
                limit: MAX_CALENDAR_BOOKINGS + 1,
              }),
              countsOf(this.deps, scope, filter.query),
            ] as const).andThen(([stored, counts]) =>
              loadViews(this.deps, scope, {
                stored: stored.slice(0, MAX_CALENDAR_BOOKINGS),
                withCustomer,
              }).map((items): BookingCalendarView => ({
                days: daysView(filter.days),
                items,
                isTruncated: stored.length > MAX_CALENDAR_BOOKINGS,
                counts,
              })),
            ),
          ),
        ),
      );
  }
}
