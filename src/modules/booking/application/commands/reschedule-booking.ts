import type { ConflictAppError, InfrastructureAppError, ValidationAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { rescheduleBooking } from '../../domain/lifecycle/booking-lifecycle';
import { localDateOf } from '../../domain/time/time-zone';
import { toBookingView } from '../booking-view-mappers';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { announce } from '../services/announce';
import { currentInstant } from '../services/clock-instant';
import { findBooking } from '../services/find-booking';
import { withinActorLimit } from '../services/limit-actor';
import { recordLostRace, saveChange } from '../services/persist-change';
import { parseStart } from '../services/request-parsing';
import { requireSlot } from '../services/require-slot';
import { retryOnLostRace } from '../services/retry-on-stale';
import { loadScheduling } from '../services/scheduling-context';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingWriteError } from '../../domain/ports/booking.repository';
import type { BookingDependencies } from '../booking-dependencies';
import type { RescheduleBookingInput } from '../contracts/booking-inputs';
import type { BookingView } from '../contracts/booking-views';
import type { FindBookingError } from '../services/find-booking';
import type { ActorLimitError } from '../services/limit-actor';
import type { SchedulingError } from '../services/scheduling-context';

export type RescheduleBookingError =
  | BookingAccessError
  | ActorLimitError
  | FindBookingError
  | ValidationAppError
  | SchedulingError
  | ConflictAppError
  | BookingWriteError
  | InfrastructureAppError;

export class RescheduleBooking {
  constructor(private readonly deps: BookingDependencies) {}

  execute(input: RescheduleBookingInput): AppResultAsync<BookingView, RescheduleBookingError> {
    const now = currentInstant(this.deps.clock);

    return this.deps.access
      .authorizeWebsite('booking.manage', input.websiteId)
      .andThen(withinActorLimit(this.deps, BOOKING_RATE_LIMITS.staffActor))
      .andThen((access) =>
        parseStart(input.start).asyncAndThen((start) =>
          retryOnLostRace(() =>
            findBooking(this.deps, access, input.bookingId).andThen(
              ({ actor, scope, stored, service, location }) => {
                const day = localDateOf(start, location.zone);
                return loadScheduling(this.deps, {
                  scope,
                  service,
                  location,
                  range: { from: day, to: day },
                  now,
                  startRules: 'staff',
                  ignoreBookingId: stored.booking.id,
                })
                  .andThen((scheduling) => requireSlot(scheduling, start))
                  .andThen((slot) =>
                    rescheduleBooking({
                      booking: stored.booking,
                      service,
                      slot,
                      actor: 'manager',
                      now,
                    }).asyncAndThen((moved) =>
                      saveChange(this.deps, { scope, before: stored, next: moved, now }),
                    ),
                  )
                  .mapErr(
                    recordLostRace(this.deps, {
                      scope,
                      serviceId: service.id,
                      stage: 'reschedule',
                    }),
                  )
                  .map((saved) => {
                    this.deps.audit.record({
                      type: 'booking.rescheduled',
                      tenantId: scope.tenantId,
                      websiteId: scope.websiteId,
                      actorId: actor.id,
                      bookingId: saved.booking.id,
                      serviceId: service.id,
                      by: 'manager',
                    });
                    announce(this.deps, {
                      kind: 'rescheduled',
                      stored: saved,
                      location,
                      websiteId: scope.websiteId,
                    });
                    return toBookingView(saved, location.zone, scope.websiteId);
                  });
              },
            ),
          ),
        ),
      );
  }
}
