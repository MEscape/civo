import type { ConflictAppError, InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { completeBooking } from '../../domain/lifecycle/booking-lifecycle';
import { toBookingView } from '../booking-view-mappers';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { withinActorLimit } from '../services/limit-actor';
import { recordStaffOutcome } from '../services/own-booking-outcome';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingWriteError } from '../../domain/ports/booking.repository';
import type { BookingDependencies } from '../booking-dependencies';
import type { BookingTargetInput } from '../contracts/booking-inputs';
import type { BookingView } from '../contracts/booking-views';
import type { FindBookingError } from '../services/find-booking';
import type { ActorLimitError } from '../services/limit-actor';

export type CompleteBookingError =
  | BookingAccessError
  | ActorLimitError
  | FindBookingError
  | ConflictAppError
  | BookingWriteError
  | InfrastructureAppError;

export class CompleteBooking {
  constructor(private readonly deps: BookingDependencies) {}

  execute(input: BookingTargetInput): AppResultAsync<BookingView, CompleteBookingError> {
    const now = currentInstant(this.deps.clock);

    return this.deps.access
      .authorizeWebsite('booking.manage', input.websiteId)
      .andThen((access) =>
        withinActorLimit(this.deps, BOOKING_RATE_LIMITS.staffActor, access.actor).map(() => access),
      )
      .andThen((access) =>
        recordStaffOutcome(this.deps, {
          access,
          bookingId: input.bookingId,
          decide: completeBooking,
          now,
        }).map(({ scope, saved, service, location }) => {
          this.deps.audit.record({
            type: 'booking.completed',
            tenantId: scope.tenantId,
            websiteId: scope.websiteId,
            actorId: access.actor.id,
            bookingId: saved.booking.id,
            serviceId: service.id,
          });
          return toBookingView(saved, location.zone, scope.websiteId);
        }),
      );
  }
}
