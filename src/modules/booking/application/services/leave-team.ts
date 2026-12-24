import type { ActorId } from '@modules/auth';

import type { InfrastructureAppError } from '@lib/errors';
import { errAsync, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { resourceImpactUnacknowledged, resourceStale } from '../../domain/errors/booking-errors';
import { isBlocking } from '../../domain/models/booking';
import { asInstant } from '../../domain/time/instant';

import { needsAcknowledgement } from './booking-impact';
import { placesBeside, reviewOf } from './calendar-impact';
import { listUpcoming } from './upcoming-bookings';

import type { CalendarImpact, CalendarReads } from './calendar-impact';
import type { CalendarChangeError } from './employee-calendar-change';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { EmployeeMove, StoredEmployee } from '../../domain/ports/team.repository';
import type { Instant } from '../../domain/time/instant';

interface Leaving {
  readonly scope: BookingScope;
  readonly employee: StoredEmployee;
  readonly location: StoredLocation;
  readonly now: Instant;
}

/**
 * Every booking of `employee` that has not started yet, confirmed or still being reserved, across
 * ALL locations (home and coverage alike): exactly those `withdrawResource` takes them off.
 */
export function previewLeavingTeam(
  deps: CalendarReads,
  { scope, employee, location, now }: Leaving,
): AppResultAsync<CalendarImpact, InfrastructureAppError> {
  return listUpcoming(deps, scope, {
    from: asInstant(now + 1),
    statuses: ['confirmed', 'held'],
    resourceId: employee.id,
  }).andThen(({ stored, isTruncated }) => {
    const bookings = stored
      .map(({ booking }) => booking)
      .filter((booking) => isBlocking(booking, now));
    return placesBeside(deps, {
      scope,
      known: location,
      ids: bookings.map(({ locationId }) => locationId),
    }).map((places) => ({
      affected: bookings.map((booking) => ({
        booking,
        reason: 'resource-unavailable' as const,
        zone: (places.get(booking.locationId) ?? location).zone,
      })),
      ...reviewOf({
        ids: stored.map(({ booking }) => booking.id),
        locationIds: 'all',
        isTruncated,
      }),
    }));
  });
}

/**
 * What has to be written for `employee` to give up their calendar: it is switched off and they are
 * withdrawn from their upcoming bookings, which a manager has to have seen first. All of them, also
 * those beyond what one review names: nobody could take a former employee off them later.
 */
export function planLeaving(
  deps: CalendarReads,
  request: Leaving & {
    readonly expected: Instant;
    readonly acknowledgeImpact: boolean;
    readonly actorId: ActorId;
  },
): AppResultAsync<EmployeeMove['leave'], CalendarChangeError> {
  const { employee, expected, acknowledgeImpact, actorId } = request;
  if (employee.updatedAt !== expected) {
    return errAsync(resourceStale());
  }
  return previewLeavingTeam(deps, request).andThen((found) =>
    needsAcknowledgement(found) && !acknowledgeImpact
      ? errAsync(resourceImpactUnacknowledged())
      : ok<EmployeeMove['leave'], CalendarChangeError>({
          stored: { ...employee, isActive: false, coverage: [] },
          expected,
          withdraw: {
            bookingIds: found.isTruncated
              ? 'upcoming'
              : found.affected.map(({ booking }) => booking.id),
            actorId,
          },
          ...(found.reviewed === undefined ? {} : { reviewed: found.reviewed }),
        }),
  );
}
