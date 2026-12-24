import type { InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import { errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { locationNotFound } from '../../domain/errors/booking-errors';
import { findAffectedBookings } from '../../domain/impact/find-affected-bookings';
import { placesOf } from '../../domain/models/bookable-resource';
import { workingWindowsOf } from '../../domain/scheduling/resource-windows';
import { asInstant } from '../../domain/time/instant';
import { addLocalDays } from '../../domain/time/local-date';
import { localDateOf } from '../../domain/time/time-zone';

import { listUpcoming } from './upcoming-bookings';

import type { BookingImpact } from './booking-impact';
import type { AffectedBooking, AvailabilityLoss } from '../../domain/impact/find-affected-bookings';
import type { BookableResource } from '../../domain/models/bookable-resource';
import type { CoverageSpell } from '../../domain/models/employee-coverage';
import type { BookingId, BookingLocationId } from '../../domain/models/ids';
import type { BookingRepository, BookingScope } from '../../domain/ports/booking.repository';
import type {
  LocationAdminRepository,
  StoredLocation,
} from '../../domain/ports/location-admin.repository';
import type { StoredResource } from '../../domain/ports/resource-admin.repository';
import type { AvailabilityPlan } from '../../domain/scheduling/availability-plan';
import type { Instant } from '../../domain/time/instant';

export interface ResourceUse {
  readonly availability: AvailabilityPlan | null;
  readonly capacity: number | null;
  readonly coverage?: readonly CoverageSpell[];
}

/** Each booking once, with the first reason found, without those already affected before. */
function newlyAffected(
  affected: readonly AffectedBooking[],
  before: ReadonlySet<BookingId>,
): AffectedBooking[] {
  const seen = new Set(before);
  return affected.filter(({ booking }) => {
    const isNew = !seen.has(booking.id);
    seen.add(booking.id);
    return isNew;
  });
}

/** An impact and the bookings it was worked out from. */
export interface ResourceImpact extends BookingImpact {
  readonly examined: readonly BookingId[];
}

export function findResourceImpact(
  deps: { readonly bookings: Pick<BookingRepository, 'list'> },
  request: {
    readonly scope: BookingScope;
    readonly location: StoredLocation;
    readonly resource: Pick<BookableResource, 'id' | 'type'> & ResourceUse;
    readonly next: ResourceUse;
    readonly now: Instant;
    /** An employee works at several places: only the bookings at `location`, judged from their home. */
    readonly placed?: { readonly home: BookingLocationId };
  },
): AppResultAsync<ResourceImpact, InfrastructureAppError> {
  const { scope, location, resource, next, now, placed } = request;

  return listUpcoming(deps, scope, {
    from: now,
    statuses: ['confirmed', 'held'],
    resourceId: resource.id,
    ...(placed === undefined ? {} : { locationId: location.id }),
  }).map(({ stored, isTruncated }) => {
    const bookings = stored.map(({ booking }) => booking);
    if (bookings.length === 0) {
      return { affected: [], examined: [], isTruncated };
    }
    const earliest = asInstant(Math.min(...bookings.map((booking) => booking.occupied.start)));
    const latest = asInstant(Math.max(...bookings.map((booking) => booking.occupied.end)));
    const dates = {
      from: addLocalDays(localDateOf(earliest, location.zone), -1),
      to: addLocalDays(localDateOf(latest, location.zone), 1),
    };
    const lossesOf = (use: ResourceUse): AvailabilityLoss[] => [
      {
        kind: 'resource',
        resourceId: resource.id,
        remaining: workingWindowsOf(
          {
            availability: use.availability,
            locationId: placed?.home ?? location.id,
            coverage: use.coverage ?? [],
          },
          location,
          dates,
        ),
      },
      {
        kind: 'places',
        resourceId: resource.id,
        places: placesOf({ type: resource.type, capacity: use.capacity }),
      },
    ];
    const affectedBy = (use: ResourceUse) =>
      lossesOf(use).flatMap((loss) => findAffectedBookings({ bookings, loss, now }));
    const before = new Set(affectedBy(resource).map(({ booking }) => booking.id));
    return {
      affected: newlyAffected(affectedBy(next), before).map((found) => ({
        ...found,
        zone: location.zone,
      })),
      examined: bookings.map(({ id }) => id),
      isTruncated,
    };
  });
}

export function impactOfChange(
  deps: {
    readonly bookings: Pick<BookingRepository, 'list'>;
    readonly locations: Pick<LocationAdminRepository, 'findById'>;
  },
  request: {
    readonly scope: BookingScope;
    readonly resource: StoredResource;
    readonly next: ResourceUse;
    readonly now: Instant;
  },
): AppResultAsync<BookingImpact, NotFoundAppError | InfrastructureAppError> {
  const { scope, resource } = request;
  return deps.locations
    .findById(scope, resource.locationId)
    .andThen((location) =>
      location === null
        ? errAsync(locationNotFound())
        : findResourceImpact(deps, { ...request, location }),
    );
}
