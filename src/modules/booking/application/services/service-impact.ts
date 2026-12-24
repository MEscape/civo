import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';

import { fieldValidationFailed } from '../../domain/errors/booking-errors';
import { BOOKING_VALIDATION_CODES, DEACTIVATION_SCOPES } from '../contracts/booking-constraints';

import { listUpcoming } from './upcoming-bookings';

import type { BookableServiceId, BookingLocationId } from '../../domain/models/ids';
import type { BookingScope, StoredBooking } from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { DeactivationScope } from '../contracts/booking-constraints';

export function parseScope(raw: string): AppResult<DeactivationScope, ValidationAppError> {
  const scope = DEACTIVATION_SCOPES.find((candidate) => candidate === raw);
  return scope === undefined
    ? err(fieldValidationFailed('scope', BOOKING_VALIDATION_CODES.idInvalid))
    : ok(scope);
}

/** The bookings a closing service reaches: confirmed ones that have not started. */
export function findServiceBookings(
  deps: Pick<ServiceAdminDependencies, 'bookings'>,
  request: {
    readonly scope: BookingScope;
    readonly serviceId: BookableServiceId;
    readonly locationId: BookingLocationId;
    readonly closing: DeactivationScope;
    readonly now: Instant;
  },
): AppResultAsync<
  { readonly stored: readonly StoredBooking[]; readonly isTruncated: boolean },
  InfrastructureAppError
> {
  const { scope, serviceId, locationId, closing, now } = request;
  return listUpcoming(deps, scope, {
    from: now,
    statuses: ['confirmed'],
    serviceId,
    ...(closing === 'location' ? { locationId } : {}),
  });
}
