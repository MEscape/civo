import type { ConflictAppError } from '@lib/errors';
import type { AppResult, AppResultAsync } from '@lib/result';

import { findBooking, findEmployeeBooking } from './find-booking';
import { recordLostRace, saveChange } from './persist-change';
import { retryOnStale } from './retry-on-stale';

import type { Booking } from '../../domain/models/booking';
import type { BookingAccessScope } from '../../domain/ports/booking-access.port';
import type {
  BookingScope,
  BookingWriteError,
  StoredBooking,
} from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { BookingDependencies } from '../booking-dependencies';
import type { FindBookingError, FoundBooking } from './find-booking';

export interface OutcomeSaved extends Pick<FoundBooking, 'service' | 'location'> {
  readonly scope: BookingScope;
  readonly saved: StoredBooking;
}

interface OutcomeRequest {
  readonly access: Pick<BookingAccessScope, 'actor' | 'scope'>;
  readonly bookingId: string;
  readonly decide: (booking: Booking, now: Instant) => AppResult<Booking, ConflictAppError>;
  readonly now: Instant;
}

export function recordOwnOutcome(
  deps: BookingDependencies,
  { access, bookingId, decide, now }: OutcomeRequest,
): AppResultAsync<OutcomeSaved, FindBookingError | ConflictAppError | BookingWriteError> {
  return retryOnStale(() =>
    findEmployeeBooking(deps, access, bookingId).andThen(({ scope, stored, service, location }) =>
      decide(stored.booking, now)
        .asyncAndThen((next) =>
          saveChange(deps, { scope, before: stored, next, now, actorId: access.actor.id }),
        )
        .mapErr(recordLostRace(deps, { scope, serviceId: service.id, stage: 'complete' }))
        .map((saved) => ({ scope, saved, service, location })),
    ),
  );
}

export function recordStaffOutcome(
  deps: BookingDependencies,
  { access, bookingId, decide, now }: OutcomeRequest,
): AppResultAsync<OutcomeSaved, FindBookingError | ConflictAppError | BookingWriteError> {
  return retryOnStale(() =>
    findBooking(deps, access, bookingId).andThen(({ scope, stored, service, location }) =>
      decide(stored.booking, now)
        .asyncAndThen((next) => saveChange(deps, { scope, before: stored, next, now }))
        .mapErr(recordLostRace(deps, { scope, serviceId: service.id, stage: 'complete' }))
        .map((saved) => ({ scope, saved, service, location })),
    ),
  );
}
