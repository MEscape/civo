import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { MAX_LOCATIONS_NAMED } from '../booking-limits';

import type { BookingLocationId } from '../../domain/models/ids';
import type { ServiceOrigin } from '../../domain/models/service-origin';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { TimeZone } from '../../domain/time/time-zone';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { LocationNameView, ServiceOriginView } from '../contracts/service-views';

export type LocationNames = ReadonlyMap<BookingLocationId, string>;

export function loadLocationNames(
  deps: Pick<ServiceAdminDependencies, 'locations'>,
  scope: BookingScope,
): AppResultAsync<LocationNames, InfrastructureAppError> {
  return deps.locations
    .listNames(scope, MAX_LOCATIONS_NAMED)
    .map(({ locations }) => new Map(locations.map((location) => [location.id, location.name])));
}

export function nameView(id: BookingLocationId, names: LocationNames): LocationNameView | null {
  const name = names.get(id);
  return name === undefined ? null : { id, name };
}

export function toOriginView(origin: ServiceOrigin, names: LocationNames): ServiceOriginView {
  switch (origin.kind) {
    case 'own':
      return { kind: 'own' };
    case 'copy':
      return { kind: 'copy', from: nameView(origin.fromLocationId, names) };
    case 'linked':
      return { kind: 'linked', from: nameView(origin.homeLocationId, names) };
  }
}

export function loadLocationZones(
  deps: Pick<ServiceAdminDependencies, 'locations'>,
  scope: BookingScope,
): AppResultAsync<ReadonlyMap<BookingLocationId, TimeZone>, InfrastructureAppError> {
  return deps.locations
    .listNames(scope, MAX_LOCATIONS_NAMED)
    .map(({ locations }) => new Map(locations.map((location) => [location.id, location.zone])));
}

export function loadLocationsById(
  deps: Pick<ServiceAdminDependencies, 'locations'>,
  scope: BookingScope,
): AppResultAsync<ReadonlyMap<BookingLocationId, StoredLocation>, InfrastructureAppError> {
  return deps.locations
    .list(scope, { limit: MAX_LOCATIONS_NAMED, offset: 0 })
    .map((locations) => new Map(locations.map((location) => [location.id, location])));
}
