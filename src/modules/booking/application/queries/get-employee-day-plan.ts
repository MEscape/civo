import type { ActorId } from '@modules/auth';

import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { ResultAsync, errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { planRelease } from '../../domain/assignment/booking-assignment';
import {
  BOOKING_VALIDATION_CODES as CODES,
  fieldValidationFailed,
} from '../../domain/errors/booking-errors';
import { completeBooking, markNoShow } from '../../domain/lifecycle/booking-lifecycle';
import { coverageOn } from '../../domain/models/employee-coverage';
import { formatLocalDate, parseLocalDate } from '../../domain/time/local-date';
import { localDateOf } from '../../domain/time/time-zone';
import { MAX_DAY_PLAN_BOOKINGS } from '../booking-limits';
import { toEmployeeBookingView } from '../booking-view-mappers';
import { currentInstant } from '../services/clock-instant';
import { daySpan, nextOf, phaseOf, workdayOf } from '../services/day-plan';
import { homeZoneOf, labelsOf, loadBookingFacts, loadLocations } from '../services/employee-labels';
import { workingWindowsOf } from '../services/scheduling-context';

import type { BookableResource } from '../../domain/models/bookable-resource';
import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingScope, StoredBooking } from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { LocalDate } from '../../domain/time/local-date';
import type { TimeZone } from '../../domain/time/time-zone';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { GetDayPlanInput } from '../contracts/employee-inputs';
import type { DayPlanItemView, DayPlanView } from '../contracts/employee-views';
import type { LocationsById } from '../services/employee-labels';

export type GetEmployeeDayPlanError =
  BookingAccessError | ValidationAppError | InfrastructureAppError;

export class GetEmployeeDayPlan {
  constructor(private readonly deps: EmployeeAreaDependencies) {}

  execute(input: GetDayPlanInput): AppResultAsync<DayPlanView, GetEmployeeDayPlanError> {
    const { access, resources } = this.deps;
    const now = currentInstant(this.deps.clock);

    return access
      .authorizeWebsite('booking.read.own', input.websiteId)
      .andThen(({ actor, scope }) =>
        ResultAsync.combine([
          resources.findEmployeeOf(scope, actor.id),
          loadLocations(this.deps, scope),
        ] as const).andThen(([own, locations]) => {
          const resolved = resolveDayContext({ own, locations, rawDate: input.date, now });
          if (resolved.kind === 'invalid') {
            return errAsync(fieldValidationFailed('date', CODES.dateRangeInvalid));
          }
          if (resolved.kind === 'empty') {
            return okAsync({
              date: resolved.date === null ? '' : formatLocalDate(resolved.date),
              today: resolved.today === null ? '' : formatLocalDate(resolved.today),
              timeZone: resolved.zone ?? '',
              items: [],
              next: null,
              workday: null,
              hasCalendar: false,
            });
          }
          const { date, today, activeZone, windows } = resolved;
          return this.day({
            scope,
            actorId: actor.id,
            own: resolved.own,
            date,
            zone: activeZone,
            now,
            locations,
          }).map((items): DayPlanView => ({
            date: formatLocalDate(date),
            today: formatLocalDate(today),
            timeZone: activeZone,
            items: items.map(({ view }) => view),
            next:
              formatLocalDate(date) === formatLocalDate(today)
                ? nextOf(
                    items.map(({ stored }) => stored.booking),
                    now,
                  )
                : null,
            workday: workdayOf(windows, activeZone),
            hasCalendar: true,
          }));
        }),
      );
  }

  private day(request: {
    readonly scope: BookingScope;
    readonly actorId: ActorId;
    readonly own: BookableResource;
    readonly date: LocalDate;
    readonly zone: TimeZone;
    readonly now: Instant;
    readonly locations: LocationsById;
  }): AppResultAsync<
    ReadonlyArray<{ readonly stored: StoredBooking; readonly view: DayPlanItemView }>,
    InfrastructureAppError
  > {
    const { scope, actorId, own: ownResource, date, zone, now, locations } = request;
    return this.deps.bookings
      .list(scope, {
        span: daySpan(date, zone),
        statuses: ['confirmed', 'completed', 'no_show'],
        assignedActorId: actorId,
        limit: MAX_DAY_PLAN_BOOKINGS,
      })
      .andThen((own) =>
        loadBookingFacts(
          this.deps,
          scope,
          own.map(({ booking }) => booking),
        ).map((facts) =>
          own.flatMap((stored) => {
            const { booking } = stored;
            const location = locations.get(booking.locationId);
            const service = facts.services.get(booking.serviceId);
            if (location === undefined) {
              return [];
            }
            return [
              {
                stored,
                view: {
                  booking: toEmployeeBookingView(stored, location.zone, scope.websiteId),
                  labels: labelsOf(booking, facts, locations),
                  phase: phaseOf(booking, now),
                  requiredDocuments: service?.requiredDocuments ?? [],
                  instructions: service?.instructions ?? null,
                  mayHandBack:
                    service !== undefined &&
                    planRelease({ booking, service, resourceId: ownResource.id, now }).kind ===
                      'release',
                  // Allow recording outcome whenever either completion OR no-show is permitted by domain rules.
                  mayRecordOutcome:
                    completeBooking(booking, now).isOk() || markNoShow(booking, now).isOk(),
                },
              },
            ];
          }),
        ),
      );
  }
}

function resolveActiveWorkday(params: {
  readonly own: BookableResource;
  readonly locations: LocationsById;
  readonly date: LocalDate;
  readonly fallbackZone: TimeZone;
}) {
  const { own, locations, date, fallbackZone } = params;
  const activePlaceId = coverageOn(own.coverage, date)?.locationId ?? own.locationId;
  const activeLocation = activePlaceId === null ? undefined : locations.get(activePlaceId);
  const activeZone = activeLocation?.zone ?? fallbackZone;
  const windows =
    activeLocation === undefined
      ? []
      : workingWindowsOf(own, activeLocation, { from: date, to: date });
  return { activeZone, windows };
}

function resolveDayContext({
  own,
  locations,
  rawDate,
  now,
}: {
  readonly own: BookableResource | null;
  readonly locations: LocationsById;
  readonly rawDate: string | undefined;
  readonly now: Instant;
}) {
  const zone = homeZoneOf(own, locations);
  const today = zone === null ? null : localDateOf(now, zone);
  const date = rawDate === undefined ? today : parseLocalDate(rawDate);
  if (date === null && rawDate !== undefined) {
    return { kind: 'invalid' as const };
  }
  if (own === null || zone === null || today === null || date === null) {
    return { kind: 'empty' as const, date, today, zone };
  }
  const { activeZone, windows } = resolveActiveWorkday({
    own,
    locations,
    date,
    fallbackZone: zone,
  });
  return { kind: 'ready' as const, own, date, today, activeZone, windows };
}
