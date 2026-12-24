import type { InfrastructureAppError } from '@lib/errors';
import { combineAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isDefined, unique } from '@lib/utils';

import { findResourceImpact } from './resource-impact';

import type { BookingImpact } from './booking-impact';
import type { ResourceUse } from './resource-impact';
import type { BookingLocationId } from '../../domain/models/ids';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type {
  LocationAdminRepository,
  StoredLocation,
} from '../../domain/ports/location-admin.repository';
import type { ReviewedBookings, StoredEmployee } from '../../domain/ports/team.repository';
import type { Instant } from '../../domain/time/instant';
import type { TeamDependencies } from '../booking-dependencies';

export interface CalendarReads {
  readonly bookings: Pick<TeamDependencies['bookings'], 'list'>;
  readonly locations: Pick<LocationAdminRepository, 'findById' | 'findByIds'>;
}

/** The places of `ids` by id, reading only those other than `known`. */
export function placesBeside(
  deps: Pick<CalendarReads, 'locations'>,
  places: {
    readonly scope: BookingScope;
    readonly known: StoredLocation;
    readonly ids: readonly BookingLocationId[];
  },
): AppResultAsync<ReadonlyMap<BookingLocationId, StoredLocation>, InfrastructureAppError> {
  const { scope, known, ids } = places;
  return deps.locations
    .findByIds(
      scope,
      unique(ids).filter((id) => id !== known.id),
    )
    .map((others) => new Map([...others, [known.id, known]]));
}

/** Whether everything was looked at, and if so what. */
export const reviewOf = ({
  isTruncated,
  ...reviewed
}: ReviewedBookings & { readonly isTruncated: boolean }): Pick<
  CalendarImpact,
  'isTruncated' | 'reviewed'
> => (isTruncated ? { isTruncated } : { isTruncated, reviewed });

/** What a change does to the employee's bookings, and which of them were looked at. */
export interface CalendarImpact extends BookingImpact {
  /** Absent when there were more bookings than one answer examines. */
  readonly reviewed?: ReviewedBookings;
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
): AppResultAsync<CalendarImpact, InfrastructureAppError> {
  const { scope, employee, location, before, next, now } = request;
  const placeIds = unique([
    employee.locationId,
    ...(before.coverage ?? []).map((spell) => spell.locationId),
    ...(next.coverage ?? []).map((spell) => spell.locationId),
  ]);

  return placesBeside(deps, { scope, known: location, ids: placeIds })
    .andThen((places) =>
      combineAsync(
        placeIds
          .map((id) => places.get(id))
          .filter(isDefined)
          .map((place) =>
            findResourceImpact(deps, {
              scope,
              location: place,
              resource: { id: employee.id, type: 'employee', ...before },
              next,
              placed: { home: employee.locationId },
              now,
            }),
          ),
      ),
    )
    .map((found) => ({
      affected: found.flatMap((impact) => impact.affected),
      ...reviewOf({
        ids: found.flatMap((impact) => impact.examined),
        locationIds: placeIds,
        isTruncated: found.some((impact) => impact.isTruncated),
      }),
    }));
}
