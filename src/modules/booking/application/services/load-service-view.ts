import type { InfrastructureAppError } from '@lib/errors';
import { ResultAsync, errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { bookingDataInvalid } from '../../domain/errors/booking-errors';
import { SERVICE_LIMITS } from '../contracts/booking-constraints';

import { loadLocationNames } from './service-names';
import { findServing } from './service-resources';
import { toServiceView } from './service-views';
import { countUpcoming } from './upcoming-bookings';

import type { ServiceAtLocation } from './load-service-at-location';
import type { StoredService } from '../../domain/models/stored-service';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { Instant } from '../../domain/time/instant';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { ServiceView } from '../contracts/service-views';

export function loadServiceView(
  deps: ServiceAdminDependencies,
  request: {
    readonly scope: BookingScope;
    readonly found: ServiceAtLocation;
    readonly now: Instant;
  },
): AppResultAsync<ServiceView, InfrastructureAppError> {
  const { scope, found, now } = request;
  const { service, location, setting } = found;
  const count = (locationId?: typeof location.id) =>
    countUpcoming(deps, scope, {
      from: now,
      statuses: ['confirmed'],
      serviceId: service.id,
      ...(locationId === undefined ? {} : { locationId }),
    });

  return ResultAsync.combine([
    loadLocationNames(deps, scope, [
      service.homeLocationId,
      service.copiedFromLocationId,
      ...service.locations.map((part) => part.locationId),
    ]),
    findServing(deps, scope, {
      locationId: location.id,
      ids: setting.resources.map((link) => link.resourceId),
    }),
    deps.services.countResourceUse(scope, SERVICE_LIMITS.listMax),
    count(location.id),
    count(),
  ] as const).map(([names, resources, use, here, all]) =>
    toServiceView({
      websiteId: scope.websiteId,
      found,
      names,
      resources,
      use: use.counts,
      futureBookingCount: here,
      futureBookingCountAll: all,
    }),
  );
}

/** Loads the view of a just-committed service; a missing setting post-commit is an infrastructure invariant violation. */
export function loadSavedServiceView(
  deps: ServiceAdminDependencies,
  request: {
    readonly scope: BookingScope;
    readonly service: StoredService;
    readonly location: StoredLocation;
    readonly now: Instant;
  },
): AppResultAsync<ServiceView, InfrastructureAppError> {
  const { scope, service, location, now } = request;
  const setting = service.locations.find((part) => part.locationId === location.id);
  return setting === undefined
    ? errAsync(bookingDataInvalid('saved service location missing'))
    : loadServiceView(deps, { scope, found: { service, location, setting }, now });
}
