import type { ActorId } from '@modules/auth';

import type {
  ConflictAppError,
  InfrastructureAppError,
  NotFoundAppError,
  ValidationAppError,
} from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { deepEqual } from '@lib/utils';

import {
  locationNotFound,
  resourceImpactUnacknowledged,
  resourceStale,
} from '../../domain/errors/booking-errors';
import { toBookingId } from '../../domain/models/ids';
import { resourcePlan } from '../../domain/models/resource-availability';

import { impactAcrossPlaces } from './calendar-impact';
import { checkInsideLocation } from './parse-employee-calendar';
import { absencesOf, weekOf } from './team-views';

import type { CalendarReads } from './calendar-impact';
import type { ParsedCalendar } from './parse-employee-calendar';
import type { ManagerChangePart } from '../../domain/models/employee-calendar';
import type { CoverageSpell } from '../../domain/models/employee-coverage';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type {
  LocationAdminRepository,
  StoredLocation,
} from '../../domain/ports/location-admin.repository';
import type { StoredEmployee } from '../../domain/ports/team.repository';
import type { Instant } from '../../domain/time/instant';
import type { TeamDependencies } from '../booking-dependencies';
import type { ResourceImpactView } from '../contracts/resource-views';

export type CalendarChangeError =
  ValidationAppError | NotFoundAppError | ConflictAppError | InfrastructureAppError;

export interface CalendarNext extends ParsedCalendar {
  readonly qualifications?: readonly string[] | undefined;
  readonly coverage?: readonly CoverageSpell[] | undefined;
}

export function locationOfEmployee(
  deps: { readonly locations: Pick<LocationAdminRepository, 'findById'> },
  scope: BookingScope,
  employee: StoredEmployee,
): AppResultAsync<StoredLocation, NotFoundAppError | InfrastructureAppError> {
  return deps.locations
    .findById(scope, employee.locationId)
    .andThen((location) => (location === null ? errAsync(locationNotFound()) : okAsync(location)));
}

function changedParts(
  employee: StoredEmployee,
  location: StoredLocation,
  next: CalendarNext,
): ManagerChangePart[] {
  const { qualifications } = next;
  return [
    ...(deepEqual(next.weekly, weekOf(employee, location)) ? [] : (['hours'] as const)),
    ...(deepEqual(next.absences, absencesOf(employee)) ? [] : (['absences'] as const)),
    ...(qualifications === undefined || deepEqual([...qualifications], employee.skills)
      ? []
      : (['qualifications'] as const)),
    ...(next.coverage === undefined || deepEqual(next.coverage, employee.coverage)
      ? []
      : (['coverage'] as const)),
  ];
}

export function previewCalendar(
  deps: CalendarReads,
  request: {
    readonly scope: BookingScope;
    readonly employee: StoredEmployee;
    readonly location: StoredLocation;
    readonly next: CalendarNext;
    readonly now: Instant;
  },
): AppResultAsync<ResourceImpactView, ValidationAppError | InfrastructureAppError> {
  const { scope, employee, location, next, now } = request;
  return checkInsideLocation(next.weekly, location.openingHours.weekly).asyncAndThen(() =>
    impactAcrossPlaces(deps, {
      scope,
      employee,
      location,
      before: { availability: employee.availability, capacity: null, coverage: employee.coverage },
      next: {
        availability: resourcePlan(next.weekly, next.absences),
        capacity: null,
        coverage: next.coverage ?? employee.coverage,
      },
      now,
    }),
  );
}

export function changeCalendar(
  deps: CalendarReads & Pick<TeamDependencies, 'team' | 'audit'>,
  request: {
    readonly scope: BookingScope;
    readonly employee: StoredEmployee;
    readonly location: StoredLocation;
    readonly next: CalendarNext;
    readonly expected: Instant;
    readonly now: Instant;
    readonly acknowledgeImpact: boolean;
    readonly byManager: boolean;
    readonly actorId: ActorId;
  },
): AppResultAsync<
  {
    readonly saved: StoredEmployee;
    readonly parts: ManagerChangePart[];
    readonly leftOpen: number;
  },
  CalendarChangeError
> {
  const { scope, employee, location, next, expected, now, actorId } = request;
  if (employee.updatedAt !== expected) {
    return errAsync(resourceStale());
  }

  const parts = changedParts(employee, location, next);
  const isTimeChanged =
    parts.includes('hours') || parts.includes('absences') || parts.includes('coverage');
  const impact = isTimeChanged
    ? previewCalendar(deps, { scope, employee, location, next, now })
    : okAsync<ResourceImpactView>({ affected: [], isTruncated: false });

  return impact.andThen((found) => {
    if ((found.affected.length > 0 || found.isTruncated) && !request.acknowledgeImpact) {
      return errAsync(resourceImpactUnacknowledged());
    }
    const stored: StoredEmployee = {
      ...employee,
      availability: resourcePlan(next.weekly, next.absences),
      coverage: next.coverage ?? employee.coverage,
      skills: next.qualifications === undefined ? employee.skills : [...next.qualifications],
    };
    const notice = request.byManager ? parts : [];
    return deps.team
      .save(scope, {
        stored,
        expected,
        now,
        notice,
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
        return { saved, parts, leftOpen: withdrawnBookingIds.length };
      });
  });
}
