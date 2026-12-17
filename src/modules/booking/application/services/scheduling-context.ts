import type { ConflictAppError, InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { ResultAsync, okAsync } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';
import { unique } from '@lib/utils';

import { canServeRequirement } from '../../domain/assignment/assignment-eligibility';
import { placesOf } from '../../domain/models/bookable-resource';
import { availabilityOnRange } from '../../domain/scheduling/availability-plan';
import { marginsOf } from '../../domain/scheduling/occupancy';
import { prepareScheduling } from '../../domain/scheduling/prepare-scheduling';
import { workingWindows, workingWindowsOf } from '../../domain/scheduling/resource-windows';
import { MAX_HORIZON_DAYS, createStartWindow } from '../../domain/scheduling/start-window';
import { addLocalDays } from '../../domain/time/local-date';
import { intersectIntervals, intervalsAtDepth } from '../../domain/time/time-interval';

import { loadBlocking, loadServingResources } from './blocking-reads';
import { loadOpenBookings, openDemandsOf } from './open-demands';

import type { BookableResource } from '../../domain/models/bookable-resource';
import type { BookableService } from '../../domain/models/bookable-service';
import type { Booking } from '../../domain/models/booking';
import type { BookableResourceId, BookingId } from '../../domain/models/ids';
import type { BookingLocationFacts } from '../../domain/ports/booking-location.repository';
import type { BookingScope, StoredBooking } from '../../domain/ports/booking.repository';
import type { ResourceSchedule, Scheduling } from '../../domain/scheduling/scheduling-types';
import type { Instant } from '../../domain/time/instant';
import type { LocalDateRange } from '../../domain/time/local-date-range';
import type { BookingDependencies, BookingFlowDependencies } from '../booking-dependencies';

export { workingWindows, workingWindowsOf };

type Reads = Pick<BookingDependencies | BookingFlowDependencies, 'bookings' | 'resources'>;

export type SchedulingError = InfrastructureAppError | ValidationAppError | ConflictAppError;

export type StartRules = 'customer' | 'staff';

export interface SchedulingRequest {
  readonly scope: BookingScope;
  readonly service: BookableService;
  readonly location: BookingLocationFacts;
  readonly range: LocalDateRange;
  readonly now: Instant;
  readonly startRules: StartRules;
  readonly ignoreBookingId?: BookingId;
}

const SLACK_DAYS = 1;

export function windowAround(range: LocalDateRange): LocalDateRange {
  return { from: addLocalDays(range.from, -SLACK_DAYS), to: addLocalDays(range.to, SLACK_DAYS) };
}

export function scheduleOf(
  resource: BookableResource,
  around: {
    readonly location: BookingLocationFacts;
    readonly window: LocalDateRange;
    readonly blocking: readonly Booking[];
  },
): ResourceSchedule {
  const { location, window, blocking } = around;
  return {
    id: resource.id,
    availability: workingWindowsOf(resource, location, window),
    busy: intervalsAtDepth(
      blocking.flatMap((booking) =>
        booking.assignments
          .filter((unit) => unit.resourceId === resource.id)
          .map((unit) => unit.occupied),
      ),
      placesOf(resource),
    ),
  };
}

export function loadScheduling(
  deps: Reads,
  request: SchedulingRequest,
): AppResultAsync<Scheduling, SchedulingError> {
  const { scope, service, location, range, now, ignoreBookingId } = request;
  const window = windowAround(range);
  const types = unique(service.requirements.map((requirement) => requirement.resourceType));
  const except = ignoreBookingId === undefined ? [] : [ignoreBookingId];

  return loadServingResources(deps, { scope, location, types }).andThen((resources) =>
    ResultAsync.combine([
      loadBlocking(deps, {
        scope,
        location,
        window,
        now,
        resourceIds: resources.map((resource) => resource.id),
        except,
      }),
      types.includes('employee')
        ? loadOpenBookings(deps, { scope, location, now, except })
        : okAsync<readonly StoredBooking[]>([]),
    ] as const).andThen(([blocking, open]) =>
      prepare(request, { resources, blocking, open, window }),
    ),
  );
}

function prepare(
  request: SchedulingRequest,
  loaded: {
    readonly resources: readonly BookableResource[];
    readonly blocking: readonly Booking[];
    readonly open: readonly StoredBooking[];
    readonly window: LocalDateRange;
  },
): AppResult<Scheduling, ValidationAppError> {
  const { resources, blocking, open, window } = loaded;
  const { service, location, range, now, startRules } = request;
  const locationWindows = availabilityOnRange(location.openingHours, window, location.zone);
  const openWindows =
    service.availability === null
      ? locationWindows
      : intersectIntervals(
          locationWindows,
          availabilityOnRange(service.availability, window, location.zone),
        );
  const schedules = new Map<BookableResourceId, ResourceSchedule>(
    resources.map((resource) => [
      resource.id,
      {
        ...scheduleOf(resource, { location, window, blocking }),
        margins: marginsOf(
          {
            id: resource.id,
            isEmployee: resource.type === 'employee',
            setupMinutes: resource.setupMinutes,
            teardownMinutes: resource.teardownMinutes,
          },
          service.rules,
        ),
      },
    ]),
  );
  const requirements = service.requirements.map((requirement) => ({
    count: requirement.count,
    resources: resources
      .filter((resource) => canServeRequirement(resource, requirement, location.id))
      .flatMap((resource) => {
        const schedule = schedules.get(resource.id);
        return schedule === undefined ? [] : [schedule];
      }),
  }));
  const isCustomer = startRules === 'customer';
  return createStartWindow({
    now,
    zone: location.zone,
    noticeMinutes: isCustomer ? service.noticeMinutes : 0,
    horizonDays: isCustomer ? service.horizonDays : MAX_HORIZON_DAYS,
  }).andThen((startWindow) =>
    prepareScheduling({
      zone: location.zone,
      range,
      rules: service.rules,
      startWindow,
      openWindows,
      requirements,
      openDemands: openDemandsOf(open, {
        employees: resources.filter(({ type }) => type === 'employee'),
        schedules,
      }),
    }),
  );
}
