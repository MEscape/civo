import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { loadClampedPage, offsetOf, resolvePageRequest, toPage } from '@lib/pagination';
import type { PageRequest } from '@lib/pagination';
import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { BOOKING_PAGE_LIMITS, MAX_LIST_RANGE_DAYS } from '../booking-limits';
import { countsOf, daysView, loadViews, resolveBookingFilter } from '../services/booking-filter';
import { currentInstant } from '../services/clock-instant';
import { mayContactCustomers } from '../services/contact-access';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingListQuery } from '../../domain/ports/booking.repository';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { ListBookingsInput } from '../contracts/booking-inputs';
import type { BookingPageView } from '../contracts/booking-views';
import type { BookingFilter } from '../services/booking-filter';

export type ListBookingsError =
  BookingAccessError | ValidationAppError | NotFoundAppError | InfrastructureAppError;

function pageQuery(filter: BookingFilter, request: PageRequest): BookingListQuery {
  return {
    ...filter.query,
    statuses: filter.statuses,
    ...(filter.assignment === undefined ? {} : { assignment: filter.assignment }),
    limit: request.pageSize,
    offset: offsetOf(request),
  };
}

export class ListBookings {
  constructor(private readonly deps: EmployeeAreaDependencies) {}

  execute(input: ListBookingsInput): AppResultAsync<BookingPageView, ListBookingsError> {
    const { access, bookings } = this.deps;
    const now = currentInstant(this.deps.clock);
    const requested = resolvePageRequest(input.page, BOOKING_PAGE_LIMITS);

    return access
      .authorizeWebsite('booking.read', input.websiteId)
      .andThen(({ scope, websiteId }) =>
        mayContactCustomers(access, websiteId).andThen((withCustomer) =>
          resolveBookingFilter(this.deps, scope, {
            input: withCustomer ? input : { ...input, customerEmail: undefined },
            now,
            maxDays: MAX_LIST_RANGE_DAYS,
          }).andThen((filter) =>
            ResultAsync.combine([
              loadClampedPage(requested, (request) =>
                ResultAsync.combine([
                  bookings.count(scope, pageQuery(filter, request)),
                  bookings.list(scope, pageQuery(filter, request)),
                ] as const).map(([total, items]) => toPage(items, total, request)),
              ),
              countsOf(this.deps, scope, filter.query),
            ] as const).andThen(([page, counts]) =>
              loadViews(this.deps, scope, { stored: page.items, withCustomer }).map(
                (items): BookingPageView => ({
                  items,
                  page: page.page,
                  pageSize: page.pageSize,
                  total: page.total,
                  pageCount: page.pageCount,
                  days: daysView(filter.days),
                  counts,
                }),
              ),
            ),
          ),
        ),
      );
  }
}
