import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { MAX_LIST_RANGE_DAYS, MAX_OWN_BOOKINGS } from '../booking-limits';
import { toEmployeeBookingView } from '../booking-view-mappers';
import { locationsOfBookings } from '../services/booking-zones';
import { parseSpan } from '../services/request-parsing';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingDependencies } from '../booking-dependencies';
import type { GetMyBookingsInput } from '../contracts/booking-inputs';
import type { EmployeeBookingView } from '../contracts/booking-views';

export type GetMyBookingsError =
  BookingAccessError | ValidationAppError | NotFoundAppError | InfrastructureAppError;

/** Returns the signed-in employee's assigned bookings in the requested span without customer data (BD-26). */
export class GetMyBookings {
  constructor(private readonly deps: BookingDependencies) {}

  execute(
    input: GetMyBookingsInput,
  ): AppResultAsync<readonly EmployeeBookingView[], GetMyBookingsError> {
    const { access, bookings } = this.deps;

    return access
      .authorizeWebsite('booking.read.own', input.websiteId)
      .andThen(({ actor, scope }) =>
        parseSpan(input, MAX_LIST_RANGE_DAYS).asyncAndThen((span) =>
          bookings
            .list(scope, {
              span,
              statuses: ['held', 'confirmed', 'completed', 'no_show'],
              assignedActorId: actor.id,
              limit: MAX_OWN_BOOKINGS,
            })
            .andThen((own) =>
              locationsOfBookings(this.deps, scope, own).map((locations) =>
                own.flatMap((stored) => {
                  const location = locations.get(stored.booking.locationId);
                  return location === undefined
                    ? []
                    : [toEmployeeBookingView(stored, location.zone, scope.websiteId)];
                }),
              ),
            ),
        ),
      );
  }
}
