import type { ActorId } from '@modules/auth';

import type { InfrastructureAppError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { MS_PER_DAY, unique } from '@lib/utils';

import { resourceImpactUnacknowledged, resourceStale } from '../../domain/errors/booking-errors';
import { toBookingId } from '../../domain/models/ids';
import { asInstant } from '../../domain/time/instant';
import { formatInstantInZone } from '../../domain/time/instant-format';
import { FUTURE_BOOKINGS_DAYS, MAX_IMPACT_BOOKINGS } from '../booking-limits';

import type { CalendarReads } from './calendar-impact';
import type { CalendarChangeError } from './employee-calendar-change';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { StoredEmployee } from '../../domain/ports/team.repository';
import type { Instant } from '../../domain/time/instant';
import type { TeamDependencies } from '../booking-dependencies';
import type { ResourceImpactView } from '../contracts/resource-views';

interface Leaving {
  readonly scope: BookingScope;
  readonly employee: StoredEmployee;
  readonly location: StoredLocation;
  readonly now: Instant;
}

/**
 * Every confirmed booking of `employee` that has not started yet across ALL locations (home and
 * coverage alike), matching the exact precondition of `withdrawResource` (`start > now`).
 */
export function previewLeavingTeam(
  deps: CalendarReads,
  { scope, employee, location, now }: Leaving,
): AppResultAsync<ResourceImpactView, InfrastructureAppError> {
  const ahead = {
    start: asInstant(now + 1),
    end: asInstant(now + FUTURE_BOOKINGS_DAYS * MS_PER_DAY),
  };

  return deps.bookings
    .list(scope, {
      span: ahead,
      statuses: ['confirmed'],
      resourceId: employee.id,
      limit: MAX_IMPACT_BOOKINGS + 1,
      offset: 0,
    })
    .andThen((found) => {
      const bookings = found.slice(0, MAX_IMPACT_BOOKINGS).map(({ booking }) => booking);
      const isTruncated = found.length > MAX_IMPACT_BOOKINGS;
      if (bookings.length === 0) {
        return okAsync({ affected: [], isTruncated });
      }
      const otherLocationIds = unique(
        bookings.map((b) => b.locationId).filter((id) => id !== location.id),
      );
      const loadOthers =
        otherLocationIds.length === 0
          ? okAsync(new Map<StoredLocation['id'], StoredLocation>())
          : deps.locations.findByIds(scope, otherLocationIds);

      return loadOthers.map((others) => ({
        isTruncated,
        affected: bookings.map((booking) => {
          const zone =
            booking.locationId === location.id
              ? location.zone
              : (others.get(booking.locationId)?.zone ?? location.zone);
          return {
            bookingId: booking.id,
            serviceId: booking.serviceId,
            timeZone: zone,
            start: formatInstantInZone(booking.start, zone),
            end: formatInstantInZone(booking.end, zone),
            reason: 'resource-unavailable' as const,
          };
        }),
      }));
    });
}

/**
 * Atomically deactivates `employee` and withdraws them from all confirmed future bookings.
 * Emits `booking.unassigned` audit events only after the transaction commits.
 */
export function leaveTeam(
  deps: CalendarReads & Pick<TeamDependencies, 'team' | 'audit'>,
  request: Leaving & {
    readonly expected: Instant;
    readonly acknowledgeImpact: boolean;
    readonly actorId: ActorId;
  },
): AppResultAsync<
  { readonly saved: StoredEmployee; readonly released: number },
  CalendarChangeError
> {
  const { scope, employee, expected, now, actorId } = request;
  if (employee.updatedAt !== expected) {
    return errAsync(resourceStale());
  }
  return previewLeavingTeam(deps, request).andThen((found) => {
    if ((found.affected.length > 0 || found.isTruncated) && !request.acknowledgeImpact) {
      return errAsync(resourceImpactUnacknowledged());
    }
    return deps.team
      .save(scope, {
        stored: { ...employee, isActive: false, coverage: [] },
        expected,
        now,
        withdraw: {
          bookingIds: found.affected.map(({ bookingId }) => toBookingId(bookingId)),
          actorId,
        },
      })
      .map(({ saved, withdrawnBookingIds }) => {
        for (const withdrawn of withdrawnBookingIds) {
          deps.audit.record({
            type: 'booking.unassigned',
            tenantId: scope.tenantId,
            websiteId: scope.websiteId,
            actorId,
            bookingId: withdrawn.bookingId,
            serviceId: withdrawn.serviceId,
            resourceId: employee.id,
          });
        }
        return { saved, released: withdrawnBookingIds.length };
      });
  });
}
