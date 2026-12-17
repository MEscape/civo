import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { Result, ResultAsync, err, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { locationNotFound, serviceNotFound } from '../../domain/errors/booking-errors';
import { parseBookableServiceId, parseBookingLocationId } from '../../domain/models/ids';

import type { StoredService, StoredServiceLocation } from '../../domain/models/stored-service';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { ServiceAdminDependencies } from '../booking-dependencies';

export interface ServiceAtLocation {
  readonly service: StoredService;
  readonly location: StoredLocation;
  readonly setting: StoredServiceLocation;
}

export type LoadServiceError = ValidationAppError | NotFoundAppError | InfrastructureAppError;

type Reads = Pick<ServiceAdminDependencies, 'services' | 'locations'>;

export function loadLocation(
  deps: Pick<Reads, 'locations'>,
  scope: BookingScope,
  rawLocationId: string,
): AppResultAsync<StoredLocation, LoadServiceError> {
  return parseBookingLocationId(rawLocationId)
    .asyncAndThen((id) => deps.locations.findById(scope, id))
    .andThen((location) => (location === null ? err(locationNotFound()) : ok(location)));
}

export function loadServiceAtLocation(
  deps: Reads,
  scope: BookingScope,
  raw: { readonly serviceId: string; readonly locationId: string },
): AppResultAsync<ServiceAtLocation, LoadServiceError> {
  return Result.combine([
    parseBookingLocationId(raw.locationId),
    parseBookableServiceId(raw.serviceId),
  ])
    .asyncAndThen(([locationId, serviceId]) =>
      ResultAsync.combine([
        deps.locations.findById(scope, locationId),
        deps.services.findById(scope, serviceId),
      ] as const),
    )
    .andThen(([location, service]) => {
      if (location === null) {
        return err(locationNotFound());
      }
      const setting = service?.locations.find((part) => part.locationId === location.id);
      return service === null || setting === undefined
        ? err(serviceNotFound())
        : ok({ service, location, setting });
    });
}
