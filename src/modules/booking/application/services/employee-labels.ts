import type { InfrastructureAppError } from '@lib/errors';
import { ResultAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isDefined, unique } from '@lib/utils';

import type { BookableResource } from '../../domain/models/bookable-resource';
import type { Booking } from '../../domain/models/booking';
import type {
  BookableResourceId,
  BookableServiceId,
  BookingLocationId,
} from '../../domain/models/ids';
import type { StoredService } from '../../domain/models/stored-service';
import type { BookingLocationFacts } from '../../domain/ports/booking-location.repository';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { TimeZone } from '../../domain/time/time-zone';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { BookingLabelsView } from '../contracts/booking-views';

export type LocationsById = ReadonlyMap<BookingLocationId, BookingLocationFacts>;

export interface EmployeePlaces {
  readonly locations: LocationsById;
  /** The clock of the person's own location, or of the website's first one for who has none. */
  readonly zone: TimeZone | null;
}

/** The locations a person works at, and `others` that are asked for, read by their ids. */
export function loadPlaces(
  deps: Pick<EmployeeAreaDependencies, 'locations' | 'locationAdmin'>,
  scope: BookingScope,
  {
    own,
    others = [],
  }: {
    readonly own: BookableResource | null;
    readonly others?: readonly BookingLocationId[];
  },
): AppResultAsync<EmployeePlaces, InfrastructureAppError> {
  const homeId = own?.locationId ?? null;
  const ids = unique(
    [homeId, ...(own?.coverage ?? []).map((spell) => spell.locationId), ...others].filter(
      isDefined,
    ),
  );
  return deps.locations.findByIds(scope, ids).andThen((locations) => {
    const home = homeId === null ? undefined : locations.get(homeId);
    return home === undefined
      ? deps.locationAdmin
          .list(scope, { limit: 1, offset: 0 })
          .map(([first]) => ({ locations, zone: first?.zone ?? null }))
      : okAsync({ locations, zone: home.zone });
  });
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
