import type { InfrastructureAppError } from '@lib/errors';
import { combineAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isDefined, unique } from '@lib/utils';

import { findResourceImpact } from './resource-impact';

import type { ResourceUse } from './resource-impact';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type {
  LocationAdminRepository,
  StoredLocation,
} from '../../domain/ports/location-admin.repository';
import type { StoredEmployee } from '../../domain/ports/team.repository';
import type { Instant } from '../../domain/time/instant';
import type { TeamDependencies } from '../booking-dependencies';
import type { ResourceImpactView } from '../contracts/resource-views';

export interface CalendarReads {
  readonly bookings: Pick<TeamDependencies['bookings'], 'list'>;
  readonly locations: Pick<LocationAdminRepository, 'findById' | 'findByIds'>;
}

export function impactAcrossPlaces(
  deps: CalendarReads,
  request: {
    readonly scope: BookingScope;
    readonly employee: StoredEmployee;
    readonly location: StoredLocation;
    readonly before: ResourceUse;
    readonly next: ResourceUse;
    readonly now: Instant;
  },
): AppResultAsync<ResourceImpactView, InfrastructureAppError> {
  const { scope, employee, location, before, next, now } = request;
  const places = unique([
    employee.locationId,
    ...(before.coverage ?? []).map((spell) => spell.locationId),
    ...(next.coverage ?? []).map((spell) => spell.locationId),
  ]);
  const otherPlaceIds = places.filter((id) => id !== location.id);

  const loadOthers =
    otherPlaceIds.length === 0
      ? okAsync(new Map<StoredLocation['id'], StoredLocation>())
      : deps.locations.findByIds(scope, otherPlaceIds);

  return loadOthers.andThen((others) => {
    const resolved = places
      .map((id) => (id === location.id ? location : others.get(id)))
      .filter(isDefined);

    return combineAsync(
      resolved.map((place) =>
        findResourceImpact(deps, {
          scope,
          location: place,
          resource: { id: employee.id, type: 'employee', ...before },
          next,
          placed: { home: employee.locationId },
          now,
        }),
      ),
    ).map((found) => ({
      affected: found
        .flatMap((impact) => impact.affected)
        .sort((a, b) => a.start.localeCompare(b.start)),
      isTruncated: found.some((impact) => impact.isTruncated),
    }));
  });
}
