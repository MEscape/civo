import type { Actor } from '@modules/auth';

import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { ResultAsync, err, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { bookingNotFound } from '../../domain/errors/booking-errors';
import { heldResourceIds } from '../../domain/models/booking';
import { parseBookingId } from '../../domain/models/ids';

import { withContext } from './booking-context';

import type { BookableResource } from '../../domain/models/bookable-resource';
import type { BookingAccessScope } from '../../domain/ports/booking-access.port';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { BookingDependencies } from '../booking-dependencies';
import type { BookingContext } from './booking-context';

export type FindBookingError = ValidationAppError | NotFoundAppError | InfrastructureAppError;

export interface FoundBooking extends BookingContext {
  readonly actor: Actor;
  readonly scope: BookingScope;
}

type Authorized = Pick<BookingAccessScope, 'actor' | 'scope'>;

export function findBooking(
  deps: BookingDependencies,
  { actor, scope }: Authorized,
  rawId: string,
): AppResultAsync<FoundBooking, FindBookingError> {
  return parseBookingId(rawId)
    .asyncAndThen((id) => deps.bookings.findById(scope, id))
    .andThen((found) => (found === null ? err(bookingNotFound()) : ok(found)))
    .andThen((stored) => withContext(deps, scope, stored))
    .map((context) => ({ ...context, actor, scope }));
}

/** Checks employee ownership BEFORE loading service/location context. */
export function findEmployeeBooking(
  deps: BookingDependencies,
  { actor, scope }: Authorized,
  rawId: string,
): AppResultAsync<FoundBooking & { readonly own: BookableResource }, FindBookingError> {
  return parseBookingId(rawId)
    .asyncAndThen((id) =>
      ResultAsync.combine([
        deps.bookings.findById(scope, id),
        deps.resources.findEmployeeOf(scope, actor.id),
      ] as const),
    )
    .andThen(([stored, own]) => {
      if (stored === null || own === null || !heldResourceIds(stored.booking).includes(own.id)) {
        return err(bookingNotFound());
      }
      return ok({ stored, own });
    })
    .andThen(({ stored, own }) =>
      withContext(deps, scope, stored).map((context) => ({ ...context, actor, scope, own })),
    );
}
