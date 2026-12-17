import type { InfrastructureAppError } from '@lib/errors';
import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isDefined, keyBy, unique } from '@lib/utils';

import { MAX_LOCATIONS_NAMED } from '../booking-limits';

import type { BookableResource } from '../../domain/models/bookable-resource';
import type { Booking } from '../../domain/models/booking';
import type {
  BookableResourceId,
  BookableServiceId,
  BookingLocationId,
} from '../../domain/models/ids';
import type { StoredService } from '../../domain/models/stored-service';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { TimeZone } from '../../domain/time/time-zone';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { BookingLabelsView } from '../contracts/booking-views';

export type LocationsById = ReadonlyMap<BookingLocationId, StoredLocation>;

export function loadLocations(
  deps: Pick<EmployeeAreaDependencies, 'locationAdmin'>,
  scope: BookingScope,
): AppResultAsync<LocationsById, InfrastructureAppError> {
  return deps.locationAdmin
    .list(scope, { limit: MAX_LOCATIONS_NAMED, offset: 0 })
    .map((locations) => keyBy(locations, (location) => location.id));
}

export interface BookingFacts {
  readonly services: ReadonlyMap<BookableServiceId, StoredService>;
  readonly resources: ReadonlyMap<BookableResourceId, Pick<BookableResource, 'name'>>;
}

export function loadBookingFacts(
  deps: Pick<EmployeeAreaDependencies, 'serviceAdmin' | 'resources'>,
  scope: BookingScope,
  bookings: readonly Booking[],
): AppResultAsync<BookingFacts, InfrastructureAppError> {
  const serviceIds = unique(bookings.map((booking) => booking.serviceId));
  const roomIds = unique(
    bookings.flatMap((booking) =>
      booking.assignments
        .filter((unit) => unit.resourceType !== 'employee')
        .map((unit) => unit.resourceId)
        .filter(isDefined),
    ),
  );
  return ResultAsync.combine([
    deps.serviceAdmin.findByIds(scope, serviceIds),
    deps.resources.findByIds(scope, roomIds),
  ] as const).map(([services, resources]) => ({ services, resources }));
}

export function labelsOf(
  booking: Booking,
  facts: {
    readonly services: ReadonlyMap<BookableServiceId, { readonly name: string }>;
    readonly resources: ReadonlyMap<BookableResourceId, { readonly name: string }>;
  },
  locations: ReadonlyMap<BookingLocationId, { readonly name: string }>,
): BookingLabelsView {
  return {
    serviceName: facts.services.get(booking.serviceId)?.name ?? null,
    locationName: locations.get(booking.locationId)?.name ?? null,
    resourceNames: booking.assignments
      .filter((unit) => unit.resourceType !== 'employee')
      .map((unit) => unit.resourceId)
      .filter(isDefined)
      .map((id) => facts.resources.get(id)?.name)
      .filter(isDefined),
  };
}

export function homeZoneOf(
  own: BookableResource | null,
  locations: LocationsById,
): TimeZone | null {
  const home = own?.locationId ? locations.get(own.locationId) : undefined;
  return home?.zone ?? [...locations.values()][0]?.zone ?? null;
}
