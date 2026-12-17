import type { InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { assignmentChangesOf } from '../../domain/assignment/booking-assignment';
import { toBookingView } from '../booking-view-mappers';
import { currentInstant } from '../services/clock-instant';
import { mayContactCustomers } from '../services/contact-access';
import { findBooking, findEmployeeBooking } from '../services/find-booking';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingDependencies } from '../booking-dependencies';
import type { BookingTargetInput } from '../contracts/booking-inputs';
import type { BookingDetailView } from '../contracts/booking-views';
import type { FindBookingError } from '../services/find-booking';

export type GetBookingError =
  BookingAccessError | FindBookingError | NotFoundAppError | InfrastructureAppError;

export class GetBooking {
  constructor(private readonly deps: BookingDependencies) {}

  execute(input: BookingTargetInput): AppResultAsync<BookingDetailView, GetBookingError> {
    const { access } = this.deps;
    const now = currentInstant(this.deps.clock);

    return access.authorizeWebsite('booking.read.own', input.websiteId).andThen((authorized) =>
      ResultAsync.combine([
        mayContactCustomers(access, authorized.websiteId),
        access.checkWebsitePermission('booking.read', authorized.websiteId),
      ] as const).andThen(([withCustomer, canReadAny]) => {
        const read =
          withCustomer || canReadAny
            ? findBooking(this.deps, authorized, input.bookingId)
            : findEmployeeBooking(this.deps, authorized, input.bookingId);

        return read.map(({ scope, stored, service, location }): BookingDetailView => {
          const view = {
            ...toBookingView(stored, location.zone, scope.websiteId),
            staffChanges: assignmentChangesOf(stored.booking, service, now),
          };
          return withCustomer ? view : { ...view, customer: null };
        });
      }),
    );
  }
}
