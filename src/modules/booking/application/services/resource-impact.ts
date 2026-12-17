import type { InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import { errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { MS_PER_DAY } from '@lib/utils';

import { locationNotFound } from '../../domain/errors/booking-errors';
import { findAffectedBookings } from '../../domain/impact/find-affected-bookings';
import { placesOf } from '../../domain/models/bookable-resource';
import { workingWindowsOf } from '../../domain/scheduling/resource-windows';
import { asInstant } from '../../domain/time/instant';
import { formatInstantInZone } from '../../domain/time/instant-format';
import { addLocalDays } from '../../domain/time/local-date';
import { localDateOf } from '../../domain/time/time-zone';
import { FUTURE_BOOKINGS_DAYS, MAX_IMPACT_BOOKINGS } from '../booking-limits';

import type { AffectedBooking, AvailabilityLoss } from '../../domain/impact/find-affected-bookings';
import type { BookableResource } from '../../domain/models/bookable-resource';
import type { Booking } from '../../domain/models/booking';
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
import type { ResourceImpactView } from '../contracts/resource-views';

export interface ResourceUse {
  readonly availability: AvailabilityPlan | null;
  readonly capacity: number | null;
  readonly coverage?: readonly CoverageSpell[];
}

export function findResourceImpact(
  deps: { readonly bookings: Pick<BookingRepository, 'list'> },
  request: {
    readonly scope: BookingScope;
    readonly location: StoredLocation;
    readonly resource: Pick<BookableResource, 'id' | 'type'> & ResourceUse;
    readonly next: ResourceUse;
    readonly now: Instant;
    readonly placed?: { readonly home: BookingLocationId };
  },
): AppResultAsync<ResourceImpactView, InfrastructureAppError> {
  const { scope, location, resource, next, now, placed } = request;
  const ahead = { start: now, end: asInstant(now + FUTURE_BOOKINGS_DAYS * MS_PER_DAY) };

  return deps.bookings
    .list(scope, {
      span: ahead,
      statuses: ['confirmed', 'held'],
      resourceId: resource.id,
      ...(placed === undefined ? {} : { locationId: location.id }),
      limit: MAX_IMPACT_BOOKINGS + 1,
      offset: 0,
    })
    .map((found) => {
      const bookings = found.slice(0, MAX_IMPACT_BOOKINGS).map(({ booking }) => booking);
      if (bookings.length === 0) {
        return { isTruncated: found.length > MAX_IMPACT_BOOKINGS, affected: [] };
      }

      const earliest = asInstant(Math.min(...bookings.map((b) => b.occupied.start)));
      const latest = asInstant(Math.max(...bookings.map((b) => b.occupied.end)));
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
      const before = new Set(affectedBy(resource).map(({ bookingId }) => bookingId));
      return {
        isTruncated: found.length > MAX_IMPACT_BOOKINGS,
        affected: viewsOf(firstReasonEach(affectedBy(next), before), bookings, location),
      };
    });
}

function firstReasonEach(
  affected: readonly AffectedBooking[],
  before: ReadonlySet<BookingId>,
): AffectedBooking[] {
  const seen = new Set(before);
  return affected.filter(({ bookingId }) => {
    const isNew = !seen.has(bookingId);
    seen.add(bookingId);
    return isNew;
  });
}

function viewsOf(
  affected: readonly AffectedBooking[],
  bookings: readonly Booking[],
  location: StoredLocation,
): ResourceImpactView['affected'] {
  const byId = new Map(bookings.map((booking) => [booking.id, booking]));
  return affected
    .flatMap(({ bookingId, reason }) => {
      const booking = byId.get(bookingId);
      return booking === undefined ? [] : [{ booking, reason }];
    })
    .sort((a, b) => a.booking.start - b.booking.start)
    .map(({ booking, reason }) => ({
      bookingId: booking.id,
      serviceId: booking.serviceId,
      timeZone: location.zone,
      start: formatInstantInZone(booking.start, location.zone),
      end: formatInstantInZone(booking.end, location.zone),
      reason,
    }));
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
): AppResultAsync<ResourceImpactView, NotFoundAppError | InfrastructureAppError> {
  const { scope, resource } = request;
  return deps.locations
    .findById(scope, resource.locationId)
    .andThen((location) =>
      location === null
        ? errAsync(locationNotFound())
        : findResourceImpact(deps, { ...request, location }),
    );
}
