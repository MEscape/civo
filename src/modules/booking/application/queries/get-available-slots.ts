import type { ValidationAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { findSlots } from '../../domain/scheduling/slot-engine';
import { MAX_AVAILABILITY_RANGE_DAYS } from '../booking-limits';
import { toAvailableSlotsView } from '../booking-view-mappers';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { resolveScopeWithinBudget } from '../services/limit-visitor';
import { loadBookable } from '../services/load-bookable';
import { parseDateRange } from '../services/request-parsing';
import { loadScheduling } from '../services/scheduling-context';

import type { BookingFlowDependencies } from '../booking-dependencies';
import type { GetAvailableSlotsInput } from '../contracts/booking-inputs';
import type { AvailableSlotsView } from '../contracts/booking-views';
import type { VisitorLimitError } from '../services/limit-visitor';
import type { BookableContextError } from '../services/load-bookable';
import type { PublicScopeError } from '../services/public-scope';
import type { SchedulingError } from '../services/scheduling-context';

export type GetAvailableSlotsError =
  | PublicScopeError
  | VisitorLimitError
  | BookableContextError
  | ValidationAppError
  | SchedulingError;

/** @authorization public Anyone may see when a service can be booked. */
export class GetAvailableSlots {
  constructor(private readonly deps: BookingFlowDependencies) {}

  execute(
    input: GetAvailableSlotsInput,
  ): AppResultAsync<AvailableSlotsView, GetAvailableSlotsError> {
    const now = currentInstant(this.deps.clock);

    return resolveScopeWithinBudget(
      this.deps,
      BOOKING_RATE_LIMITS.searchClient,
      input.websiteId,
    ).andThen((scope) =>
      parseDateRange(input, MAX_AVAILABILITY_RANGE_DAYS).asyncAndThen((range) =>
        loadBookable(this.deps, scope, {
          serviceId: input.serviceId,
          locationId: input.locationId,
          channel: 'online',
        }).andThen(({ service, location }) =>
          loadScheduling(this.deps, {
            scope,
            service,
            location,
            range,
            now,
            startRules: 'customer',
          }).map((scheduling) => toAvailableSlotsView(findSlots(scheduling), location.zone)),
        ),
      ),
    );
  }
}
