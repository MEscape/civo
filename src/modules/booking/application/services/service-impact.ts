import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { ResultAsync, err, ok } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';

import { fieldValidationFailed } from '../../domain/errors/booking-errors';
import { BOOKING_VALIDATION_CODES, DEACTIVATION_SCOPES } from '../contracts/booking-constraints';

import { listFutureServiceBookings, toServiceBookingView } from './service-bookings';
import { loadLocationZones } from './service-names';

import type { BookingLocationId } from '../../domain/models/ids';
import type { StoredService } from '../../domain/models/stored-service';
import type { BookingScope, StoredBooking } from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { DeactivationScope } from '../contracts/booking-constraints';
import type { DeactivationImpactView } from '../contracts/service-views';

export function parseScope(raw: string): AppResult<DeactivationScope, ValidationAppError> {
  const scope = DEACTIVATION_SCOPES.find((candidate) => candidate === raw);
  return scope === undefined
    ? err(fieldValidationFailed('scope', BOOKING_VALIDATION_CODES.idInvalid))
    : ok(scope);
}

export interface ServiceImpact {
  readonly stored: readonly StoredBooking[];
  readonly isTruncated: boolean;
  readonly view: DeactivationImpactView;
}

export function findServiceImpact(
  deps: ServiceAdminDependencies,
  request: {
    readonly scope: BookingScope;
    readonly service: StoredService;
    readonly locationId: BookingLocationId;
    readonly closing: DeactivationScope;
    readonly now: Instant;
  },
): AppResultAsync<ServiceImpact, InfrastructureAppError> {
  const { scope, service, locationId, closing, now } = request;
  return ResultAsync.combine([
    listFutureServiceBookings(deps, {
      scope,
      serviceId: service.id,
      ...(closing === 'location' ? { locationId } : {}),
      now,
    }),
    loadLocationZones(deps, scope),
  ] as const).map(([{ stored, isTruncated }, zones]) => ({
    stored,
    isTruncated,
    view: {
      scope: closing,
      locationCount: closing === 'location' ? 1 : service.locations.length,
      futureBookingCount: stored.length,
      bookings: stored.flatMap((booking) => {
        const zone = zones.get(booking.booking.locationId);
        return zone === undefined ? [] : [toServiceBookingView(booking, zone)];
      }),
      isTruncated,
    },
  }));
}
