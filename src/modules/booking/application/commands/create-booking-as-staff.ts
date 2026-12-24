import type { ConflictAppError, InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { err, errAsync, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { BOOKING_ERROR_CODES as CODES, bookingConflict } from '../../domain/errors/booking-errors';
import { confirmBooking, createHold } from '../../domain/lifecycle/booking-hold';
import { assignmentNoticesOf } from '../../domain/models/actor-message';
import { privateSessionKey } from '../../domain/models/booking-session';
import { snapshotOf } from '../../domain/models/service-snapshot';
import { normalizeEmail } from '../../domain/policies/customer-access';
import { localDateOf } from '../../domain/time/time-zone';
import { toBookingView } from '../booking-view-mappers';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { announce } from '../services/announce';
import { currentInstant } from '../services/clock-instant';
import { HOLD_DURATION } from '../services/hold-duration';
import { withinActorLimit } from '../services/limit-actor';
import { loadBookable } from '../services/load-bookable';
import { recordLostRace } from '../services/persist-change';
import { parseStart } from '../services/request-parsing';
import { requireSlot } from '../services/require-slot';
import { retryOnLostRace } from '../services/retry-on-stale';
import { loadScheduling } from '../services/scheduling-context';

import type { BookableServiceId, BookingId, BookingLocationId } from '../../domain/models/ids';
import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type {
  BookingScope,
  BookingWriteError,
  StoredBooking,
} from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { BookingDependencies } from '../booking-dependencies';
import type { CreateBookingAsStaffInput } from '../contracts/booking-inputs';
import type { BookingView } from '../contracts/booking-views';
import type { ActorLimitError } from '../services/limit-actor';
import type { BookableContextError } from '../services/load-bookable';
import type { SchedulingError } from '../services/scheduling-context';

export type CreateBookingAsStaffError =
  | BookingAccessError
  | ActorLimitError
  | BookableContextError
  | ValidationAppError
  | SchedulingError
  | ConflictAppError
  | BookingWriteError
  | InfrastructureAppError;

export class CreateBookingAsStaff {
  constructor(private readonly deps: BookingDependencies) {}

  execute(
    input: CreateBookingAsStaffInput,
  ): AppResultAsync<BookingView, CreateBookingAsStaffError> {
    const { bookings, identity, audit, clock } = this.deps;
    const now = currentInstant(clock);

    return this.deps.access
      .authorizeWebsite('booking.manage', input.websiteId)
      .andThen(withinActorLimit(this.deps, BOOKING_RATE_LIMITS.staffActor))
      .andThen(({ actor, scope }) =>
        parseStart(input.start).asyncAndThen((start) =>
          loadBookable(this.deps, scope, {
            serviceId: input.serviceId,
            locationId: input.locationId,
            channel: 'staff',
          }).map((bookable) => ({ actor, scope, start, ...bookable })),
        ),
      )
      .andThen(({ actor, scope, start, service, location }) => {
        const day = localDateOf(start, location.zone);
        const range = { from: day, to: day };
        const id =
          input.requestKey === undefined
            ? identity.nextId()
            : identity.idFor([scope.tenantId, actor.id, 'create-booking', input.requestKey]);

        return retryOnLostRace(() =>
          loadScheduling(this.deps, {
            scope,
            service,
            location,
            range,
            now,
            startRules: 'staff',
          })
            .andThen((scheduling) => requireSlot(scheduling, start))
            .andThen((slot) =>
              createHold({
                id,
                service,
                locationId: location.id,
                channel: 'staff',
                slot,
                now,
                holdMinutes: HOLD_DURATION,
              })
                .andThen((held) =>
                  confirmBooking({ booking: held, service, customer: input.customer, now }),
                )
                .asyncAndThen((booking) =>
                  bookings.create(
                    scope,
                    {
                      booking,
                      placement: {
                        reference: identity.nextReference(),
                        participants: 1,
                        sessionKey: privateSessionKey(id),
                        sessionCapacity: 1,
                        snapshot: snapshotOf(service),
                      },
                      notices: assignmentNoticesOf(null, booking),
                      actorId: actor.id,
                    },
                    now,
                  ),
                ),
            ),
        )
          .map((stored) => ({ stored, isReplay: false }))
          .orElse((error) =>
            // The booking a first try stored takes its id, and may well fill the time asked for.
            error.kind === 'conflict' && input.requestKey !== undefined
              ? this.replay(scope, id, {
                  serviceId: service.id,
                  locationId: location.id,
                  start,
                  email: normalizeEmail(input.customer.email),
                }).andThen((stored) =>
                  stored === null ? err(error) : ok({ stored, isReplay: true }),
                )
              : errAsync(error),
          )
          .mapErr(recordLostRace(this.deps, { scope, serviceId: service.id, stage: 'create' }))
          .map(({ stored, isReplay }) => {
            if (!isReplay) {
              audit.record({
                type: 'booking.confirmed',
                tenantId: scope.tenantId,
                websiteId: scope.websiteId,
                actorId: actor.id,
                bookingId: stored.booking.id,
                serviceId: service.id,
              });
              announce(this.deps, {
                kind: 'confirmed',
                stored,
                location,
                websiteId: scope.websiteId,
              });
            }
            return toBookingView(stored, location.zone, scope.websiteId);
          });
      });
  }

  /** The booking stored under the request key; `null` when none is. */
  private replay(
    scope: BookingScope,
    id: BookingId,
    expected: {
      readonly serviceId: BookableServiceId;
      readonly locationId: BookingLocationId;
      readonly start: Instant;
      readonly email: string | null;
    },
  ): AppResultAsync<StoredBooking | null, BookingWriteError> {
    return this.deps.bookings.findById(scope, id).andThen((found) => {
      if (found === null) {
        return ok(null);
      }
      const same =
        found.booking.serviceId === expected.serviceId &&
        found.booking.locationId === expected.locationId &&
        found.booking.start === expected.start &&
        normalizeEmail(found.booking.customer?.email) === expected.email;
      return same
        ? ok(found)
        : err(
            bookingConflict(CODES.referenceTaken, 'The request key was used for another booking.'),
          );
    });
  }
}
