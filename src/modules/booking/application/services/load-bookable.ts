import type {
  ConflictAppError,
  InfrastructureAppError,
  NotFoundAppError,
  ValidationAppError,
} from '@lib/errors';
import { Result, ResultAsync, err, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import {
  BOOKING_ERROR_CODES as CODES,
  bookingConflict,
  locationNotFound,
  serviceNotFound,
} from '../../domain/errors/booking-errors';
import { parseBookableServiceId, parseBookingLocationId } from '../../domain/models/ids';
import { serviceAtLocation } from '../../domain/models/service-at-location';
import { evaluateBookable } from '../../domain/policies/service-policy';

import type { BookableService } from '../../domain/models/bookable-service';
import type { BookingChannel } from '../../domain/policies/service-policy';
import type { BookingLocationFacts } from '../../domain/ports/booking-location.repository';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { BookingDependencies, BookingFlowDependencies } from '../booking-dependencies';

export interface BookableContext {
  readonly service: BookableService;
  readonly location: BookingLocationFacts;
}

export type BookableContextError =
  ValidationAppError | NotFoundAppError | ConflictAppError | InfrastructureAppError;

type Reads = Pick<BookingDependencies | BookingFlowDependencies, 'services' | 'locations'>;

export function loadServiceAndLocation(
  deps: Reads,
  scope: BookingScope,
  raw: { readonly serviceId: string; readonly locationId: string },
): AppResultAsync<BookableContext, ValidationAppError | NotFoundAppError | InfrastructureAppError> {
  return Result.combine([
    parseBookableServiceId(raw.serviceId),
    parseBookingLocationId(raw.locationId),
  ])
    .asyncAndThen(([serviceId, locationId]) =>
      ResultAsync.combine([
        deps.services.findById(scope, serviceId),
        deps.locations.findById(scope, locationId),
      ] as const),
    )
    .andThen(([service, location]) => {
      if (service === null) {
        return err(serviceNotFound());
      }
      if (location === null) {
        return err(locationNotFound());
      }
      return ok({ service: serviceAtLocation(service, location.id), location });
    });
}

export function loadBookable(
  deps: Reads,
  scope: BookingScope,
  raw: {
    readonly serviceId: string;
    readonly locationId: string;
    readonly channel: BookingChannel;
  },
): AppResultAsync<BookableContext, BookableContextError> {
  const { channel } = raw;
  return loadServiceAndLocation(deps, scope, raw).andThen((context) => {
    const denial = evaluateBookable(context.service, context.location.id, channel);
    if (denial === 'service-inactive') {
      return err(bookingConflict(CODES.serviceInactive, 'The service cannot be booked.'));
    }
    if (denial === 'location-not-offered' || !context.location.isActive) {
      return err(bookingConflict(CODES.locationNotOffered, 'The service is not offered here.'));
    }
    return ok(context);
  });
}
