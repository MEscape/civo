import type { ConflictAppError, InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { cancelBooking } from '../../domain/lifecycle/booking-lifecycle';
import { toBookingView } from '../booking-view-mappers';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { announce } from '../services/announce';
import { currentInstant } from '../services/clock-instant';
import { findBooking } from '../services/find-booking';
import { withinActorLimit } from '../services/limit-actor';
import { recordLostRace, saveChange } from '../services/persist-change';
import { retryOnStale } from '../services/retry-on-stale';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingWriteError } from '../../domain/ports/booking.repository';
import type { BookingDependencies } from '../booking-dependencies';
import type { BookingTargetInput } from '../contracts/booking-inputs';
import type { BookingView } from '../contracts/booking-views';
import type { FindBookingError } from '../services/find-booking';
import type { ActorLimitError } from '../services/limit-actor';

export type CancelBookingError =
  | BookingAccessError
  | ActorLimitError
  | FindBookingError
  | ConflictAppError
  | BookingWriteError
  | InfrastructureAppError;

export class CancelBooking {
  constructor(private readonly deps: BookingDependencies) {}

  execute(input: BookingTargetInput): AppResultAsync<BookingView, CancelBookingError> {
    const now = currentInstant(this.deps.clock);

    return this.deps.access
      .authorizeWebsite('booking.manage', input.websiteId)
      .andThen((access) =>
        withinActorLimit(this.deps, BOOKING_RATE_LIMITS.staffActor, access.actor).map(() => access),
      )
      .andThen((access) =>
        retryOnStale(() =>
          findBooking(this.deps, access, input.bookingId).andThen(
            ({ actor, scope, stored, service, location }) =>
              cancelBooking({ booking: stored.booking, service, actor: 'manager', now })
                .asyncAndThen((cancelled) =>
                  saveChange(this.deps, { scope, before: stored, next: cancelled, now }),
                )
                .mapErr(
                  recordLostRace(this.deps, { scope, serviceId: service.id, stage: 'cancel' }),
                )
                .map((saved) => {
                  this.deps.audit.record({
                    type: 'booking.cancelled',
                    tenantId: scope.tenantId,
                    websiteId: scope.websiteId,
                    actorId: actor.id,
                    bookingId: saved.booking.id,
                    serviceId: service.id,
                    by: 'manager',
                  });
                  announce(this.deps, {
                    kind: 'cancelled',
                    stored: saved,
                    location,
                    websiteId: scope.websiteId,
                  });
                  return toBookingView(saved, location.zone, scope.websiteId);
                }),
          ),
        ),
      );
  }
}
