import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { ResultAsync, errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isDefined, keyBy, unique } from '@lib/utils';

import { rankBookings } from '../../domain/assignment/assignment-ranking';
import { findClaimableCandidate } from '../../domain/assignment/booking-assignment';
import {
  BOOKING_VALIDATION_CODES as CODES,
  fieldValidationFailed,
} from '../../domain/errors/booking-errors';
import { heldResourceIds } from '../../domain/models/booking';
import { serviceAtLocation } from '../../domain/models/service-at-location';
import { serviceAsBooked } from '../../domain/models/service-snapshot';
import { mayEmployeeClaim } from '../../domain/policies/service-policy';
import { MAX_OPEN_BOOKINGS } from '../booking-limits';
import { toEmployeeBookingView, toFitView } from '../booking-view-mappers';
import { daysOf } from '../services/assignment-candidates';
import { locationsOfBookings } from '../services/booking-zones';
import { currentInstant } from '../services/clock-instant';
import { labelsOf } from '../services/employee-labels';
import { blockingAround, servicesOfBookings } from '../services/open-booking-context';
import { isOnDay, parseOpenFilter, startsOnDay } from '../services/open-booking-filter';
import { scheduleOf, windowAround } from '../services/scheduling-context';

import type { scheduleTooLarge } from '../../domain/errors/booking-errors';
import type { BookableResource } from '../../domain/models/bookable-resource';
import type { BookableService } from '../../domain/models/bookable-service';
import type { Booking } from '../../domain/models/booking';
import type { EmployeePreferences } from '../../domain/models/employee-preferences';
import type { BookableServiceId, BookingLocationId } from '../../domain/models/ids';
import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingLocationFacts } from '../../domain/ports/booking-location.repository';
import type { BookingScope, StoredBooking } from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { OpenBookingView, OpenBookingsView } from '../contracts/booking-views';
import type { GetOpenBookingsInput } from '../contracts/employee-inputs';
import type { OpenFilter } from '../services/open-booking-filter';

export type GetOpenBookingsError =
  | BookingAccessError
  | ValidationAppError
  | NotFoundAppError
  | InfrastructureAppError
  | ReturnType<typeof scheduleTooLarge>;

interface Offered {
  readonly stored: StoredBooking;
  readonly location: BookingLocationFacts;
}

export class GetOpenBookings {
  constructor(private readonly deps: EmployeeAreaDependencies) {}

  execute(input: GetOpenBookingsInput): AppResultAsync<OpenBookingsView, GetOpenBookingsError> {
    const { access, resources, bookings, preferences, clock } = this.deps;
    const now = currentInstant(clock);
    const filter = parseOpenFilter(input);

    return access
      .authorizeWebsite('booking.claim.own', input.websiteId)
      .andThen(({ actor, scope }) => {
        if (filter === null) {
          return errAsync(fieldValidationFailed('filter', CODES.idInvalid));
        }
        return resources.findEmployeeOf(scope, actor.id).andThen((own) => {
          if (own === null) {
            return okAsync({ items: [], isTruncated: false });
          }
          return ResultAsync.combine([
            bookings.listOpen(scope, {
              now,
              // One more than the bound: it tells a full list from a cut one.
              limit: MAX_OPEN_BOOKINGS + 1,
              ...(filter.locationId === undefined ? {} : { locationId: filter.locationId }),
              ...(filter.date === undefined ? {} : { startsIn: startsOnDay(filter.date) }),
            }),
            preferences.findMany(scope, [own.id]),
          ] as const).andThen(([found, saved]) => {
            const open = found.slice(0, MAX_OPEN_BOOKINGS);
            return this.offered({ scope, own, open, now, filter }, saved.get(own.id) ?? null).map(
              (items) => ({ items, isTruncated: found.length > open.length }),
            );
          });
        });
      });
  }

  private offered(
    request: {
      readonly scope: BookingScope;
      readonly own: BookableResource;
      readonly open: readonly StoredBooking[];
      readonly now: Instant;
      readonly filter: OpenFilter;
    },
    wishes: EmployeePreferences | null,
  ): AppResultAsync<readonly OpenBookingView[], GetOpenBookingsError> {
    const { scope, own, open, now, filter } = request;
    if (open.length === 0) {
      return okAsync([]);
    }
    return ResultAsync.combine([
      servicesOfBookings(this.deps, scope, open),
      locationsOfBookings(this.deps, scope, open),
      blockingAround(this.deps, { scope, own: own.id, open, now }),
    ] as const).andThen(([services, locations, blocking]) => {
      const fits = open.flatMap((stored) => {
        const service = services.get(stored.booking.serviceId);
        const location = locations.get(stored.booking.locationId);
        return service === undefined ||
          location === undefined ||
          !isOnDay(stored.booking, location.zone, filter)
          ? []
          : this.fits(stored, {
              own,
              service: serviceAsBooked(
                serviceAtLocation(service, stored.booking.locationId),
                stored.placement.snapshot,
              ),
              location,
              blocking,
              now,
            });
      });
      return this.labelAndRank({ scope, fits, alreadyLoaded: { services, locations }, wishes });
    });
  }

  private labelAndRank({
    scope,
    fits,
    alreadyLoaded,
    wishes,
  }: {
    readonly scope: BookingScope;
    readonly fits: readonly Offered[];
    readonly alreadyLoaded: {
      readonly services: ReadonlyMap<BookableServiceId, BookableService>;
      readonly locations: ReadonlyMap<BookingLocationId, BookingLocationFacts>;
    };
    readonly wishes: EmployeePreferences | null;
  }): AppResultAsync<readonly OpenBookingView[], InfrastructureAppError> {
    if (fits.length === 0) {
      return okAsync([]);
    }
    const fitById = keyBy(fits, ({ stored }) => stored.booking.id);
    const roomIds = unique(
      fits.flatMap(({ stored }) =>
        stored.booking.assignments
          .filter((unit) => unit.resourceType !== 'employee')
          .map((unit) => unit.resourceId)
          .filter(isDefined),
      ),
    );
    // Reuse already-loaded services & locations; only fetch room names in one batched call.
    return this.deps.resources.findByIds(scope, roomIds).map((rooms) => {
      const facts = { services: alreadyLoaded.services, resources: rooms };
      return rankBookings({
        bookings: fits.map(({ stored, location }) => ({
          booking: stored.booking,
          zone: location.zone,
        })),
        preferences: wishes,
      }).flatMap(({ booking, fit }) => {
        const found = fitById.get(booking.id);
        return found === undefined
          ? []
          : [
              {
                booking: toEmployeeBookingView(found.stored, found.location.zone, scope.websiteId),
                fit: toFitView(fit),
                labels: labelsOf(booking, facts, alreadyLoaded.locations),
              },
            ];
      });
    });
  }

  private fits(
    stored: StoredBooking,
    context: {
      readonly own: BookableResource;
      readonly service: BookableService;
      readonly location: BookingLocationFacts;
      readonly blocking: readonly Booking[];
      readonly now: Instant;
    },
  ): Offered[] {
    const { own, service, location, blocking, now } = context;
    const { booking } = stored;
    if (!mayEmployeeClaim(service) || heldResourceIds(booking).includes(own.id)) {
      return [];
    }
    const window = windowAround(daysOf(booking, location));
    const candidate = {
      resource: own,
      schedule: scheduleOf(own, {
        location,
        window,
        blocking: blocking.filter((other) => other.id !== booking.id),
      }),
    };
    const claimable = findClaimableCandidate({ booking, service, candidate, now });
    return claimable === null ? [] : [{ stored, location }];
  }
}
