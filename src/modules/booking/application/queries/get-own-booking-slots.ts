import type { ValidationAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { findSlots } from '../../domain/scheduling/slot-engine';
import { MAX_AVAILABILITY_RANGE_DAYS } from '../booking-limits';
import { toAvailableSlotsView } from '../booking-view-mappers';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { findOwnBooking } from '../services/find-own-booking';
import { resolveScopeWithinBudget } from '../services/limit-visitor';
import { loadOwnBookingScheduling } from '../services/own-booking-scheduling';
import { parseDateRange } from '../services/request-parsing';

import type { BookingFlowDependencies } from '../booking-dependencies';
import type { GetOwnBookingSlotsInput } from '../contracts/booking-inputs';
import type { AvailableSlotsView } from '../contracts/booking-views';
import type { FindOwnBookingError } from '../services/find-own-booking';
import type { VisitorLimitError } from '../services/limit-visitor';
import type { PublicScopeError } from '../services/public-scope';
import type { SchedulingError } from '../services/scheduling-context';

export type GetOwnBookingSlotsError =
  PublicScopeError | VisitorLimitError | FindOwnBookingError | ValidationAppError | SchedulingError;

/** @authorization public The reference together with the booking's address proves ownership. */
export class GetOwnBookingSlots {
  constructor(private readonly deps: BookingFlowDependencies) {}

  execute(
    input: GetOwnBookingSlotsInput,
  ): AppResultAsync<AvailableSlotsView, GetOwnBookingSlotsError> {
    const now = currentInstant(this.deps.clock);

    return resolveScopeWithinBudget(
      this.deps,
      BOOKING_RATE_LIMITS.lookupClient,
      input.websiteId,
    ).andThen((scope) =>
      parseDateRange(input, MAX_AVAILABILITY_RANGE_DAYS).asyncAndThen((range) =>
        findOwnBooking(this.deps, scope, input).andThen((own) =>
          loadOwnBookingScheduling(this.deps, { scope, own, range, now }).map((scheduling) =>
            toAvailableSlotsView(findSlots(scheduling), own.location.zone),
          ),
        ),
      ),
    );
  }
}
