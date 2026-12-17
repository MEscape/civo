import type { ConflictAppError, InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { err, errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { assignResource, findClaimableCandidate } from '../../domain/assignment/booking-assignment';
import { BOOKING_ERROR_CODES as CODES, bookingConflict } from '../../domain/errors/booking-errors';
import { hasOpenUnits, heldResourceIds } from '../../domain/models/booking';
import { mayEmployeeClaim } from '../../domain/policies/service-policy';
import { toEmployeeBookingView } from '../booking-view-mappers';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { daysOf } from '../services/assignment-candidates';
import { loadBlocking } from '../services/blocking-reads';
import { currentInstant } from '../services/clock-instant';
import { findBooking } from '../services/find-booking';
import { withinActorLimit } from '../services/limit-actor';
import { recordLostRace, saveChange } from '../services/persist-change';
import { retryOnStale } from '../services/retry-on-stale';
import { scheduleOf, windowAround } from '../services/scheduling-context';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingWriteError } from '../../domain/ports/booking.repository';
import type { BookingDependencies } from '../booking-dependencies';
import type { BookingTargetInput } from '../contracts/booking-inputs';
import type { EmployeeBookingView } from '../contracts/booking-views';
import type { FindBookingError } from '../services/find-booking';
import type { ActorLimitError } from '../services/limit-actor';
import type { SchedulingError } from '../services/scheduling-context';

export type ClaimBookingError =
  | BookingAccessError
  | ActorLimitError
  | FindBookingError
  | ValidationAppError
  | SchedulingError
  | ConflictAppError
  | BookingWriteError
  | InfrastructureAppError;

export class ClaimBooking {
  constructor(private readonly deps: BookingDependencies) {}

  execute(input: BookingTargetInput): AppResultAsync<EmployeeBookingView, ClaimBookingError> {
    const now = currentInstant(this.deps.clock);

    return this.deps.access
      .authorizeWebsite('booking.claim.own', input.websiteId)
      .andThen((access) =>
        withinActorLimit(this.deps, BOOKING_RATE_LIMITS.claimActor, access.actor).map(() => access),
      )
      .andThen((access) =>
        retryOnStale(() =>
          findBooking(this.deps, access, input.bookingId).andThen(
            ({ actor, scope, stored, service, location }) =>
              this.deps.resources.findEmployeeOf(scope, actor.id).andThen((own) => {
                const { booking } = stored;
                const view = (next: typeof stored) =>
                  toEmployeeBookingView(next, location.zone, scope.websiteId);
                if (own === null) {
                  return errAsync(
                    bookingConflict(CODES.notEligible, 'You have no calendar to take it on.'),
                  );
                }
                if (heldResourceIds(booking).includes(own.id)) {
                  return okAsync(view(stored));
                }
                if (!mayEmployeeClaim(service)) {
                  return errAsync(
                    bookingConflict(CODES.notClaimable, 'This booking is assigned by a manager.'),
                  );
                }
                if (!hasOpenUnits(booking)) {
                  return errAsync(
                    bookingConflict(CODES.alreadyAssigned, 'The booking has already been taken.'),
                  );
                }
                const window = windowAround(daysOf(booking, location));
                return loadBlocking(this.deps, {
                  scope,
                  location,
                  window,
                  now,
                  resourceIds: [own.id],
                  except: [booking.id],
                })
                  .andThen((blocking) => {
                    const candidate = {
                      resource: own,
                      schedule: scheduleOf(own, { location, window, blocking }),
                    };
                    const claimable = findClaimableCandidate({ booking, service, candidate, now });
                    return claimable === null
                      ? err(bookingConflict(CODES.notEligible, 'You cannot serve this booking.'))
                      : assignResource({ booking, candidate: claimable, now });
                  })
                  .andThen((claimed) =>
                    saveChange(this.deps, {
                      scope,
                      before: stored,
                      next: claimed,
                      now,
                      actorId: actor.id,
                    }),
                  )
                  .mapErr(
                    recordLostRace(this.deps, { scope, serviceId: service.id, stage: 'assign' }),
                  )
                  .map((saved) => {
                    this.deps.audit.record({
                      type: 'booking.assigned',
                      tenantId: scope.tenantId,
                      websiteId: scope.websiteId,
                      actorId: actor.id,
                      bookingId: saved.booking.id,
                      serviceId: service.id,
                      resourceId: own.id,
                      how: 'claim',
                    });
                    return view(saved);
                  });
              }),
          ),
        ),
      );
  }
}
