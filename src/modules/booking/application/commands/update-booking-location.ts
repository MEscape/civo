import type { Actor } from '@modules/auth';

import type {
  ConflictAppError,
  InfrastructureAppError,
  NotFoundAppError,
  ValidationAppError,
} from '@lib/errors';
import { Result, errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { deepEqual } from '@lib/utils';

import {
  locationImpactUnacknowledged,
  locationNotFound,
  locationStale,
  timeZoneLocked,
} from '../../domain/errors/booking-errors';
import { parseBookingLocationId } from '../../domain/models/ids';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { withinActorLimit } from '../services/limit-actor';
import { changedSections } from '../services/location-changes';
import {
  countFutureBookings,
  findNewlyAffected,
  hasFutureLiveBookings,
} from '../services/location-impact';
import { toLocationView } from '../services/location-views';
import { parseLocationInput } from '../services/parse-location-input';
import { parseVersion } from '../services/parse-version';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { Instant } from '../../domain/time/instant';
import type { LocationAdminDependencies } from '../booking-dependencies';
import type { UpdateLocationInput } from '../contracts/location-inputs';
import type { LocationImpactView, LocationView } from '../contracts/location-views';
import type { ActorLimitError } from '../services/limit-actor';
import type { ParsedLocation } from '../services/parse-location-input';

export type UpdateBookingLocationError =
  | BookingAccessError
  | ActorLimitError
  | ValidationAppError
  | NotFoundAppError
  | ConflictAppError
  | InfrastructureAppError;

const NO_IMPACT: LocationImpactView = { affected: [], isTruncated: false };

export class UpdateBookingLocation {
  constructor(private readonly deps: LocationAdminDependencies) {}

  execute(input: UpdateLocationInput): AppResultAsync<LocationView, UpdateBookingLocationError> {
    const { access, locations, clock } = this.deps;
    const now = currentInstant(clock);

    return access
      .authorizeWebsite('booking.configure', input.websiteId)
      .andThen((authorized) =>
        withinActorLimit(this.deps, BOOKING_RATE_LIMITS.staffActor, authorized.actor).map(
          () => authorized,
        ),
      )
      .andThen(({ actor, scope }) =>
        Result.combine([
          parseBookingLocationId(input.locationId),
          parseLocationInput(input),
          parseVersion('expectedVersion', input.expectedVersion),
        ]).asyncAndThen(([id, next, expected]) =>
          locations
            .findById(scope, id)
            .andThen((current) =>
              current === null
                ? errAsync(locationNotFound())
                : this.change({ actor, scope, current, next, expected, now, input }),
            ),
        ),
      );
  }

  private change(request: {
    readonly actor: Actor;
    readonly scope: BookingScope;
    readonly current: StoredLocation;
    readonly next: ParsedLocation;
    readonly expected: Instant;
    readonly now: Instant;
    readonly input: UpdateLocationInput;
  }): AppResultAsync<LocationView, UpdateBookingLocationError> {
    const { actor, scope, current, next, expected, now, input } = request;
    const { locations, audit } = this.deps;

    if (current.updatedAt !== expected) {
      return errAsync(locationStale());
    }
    const isZoneChanged = next.zone !== current.zone;
    const isHoursChanged = !deepEqual(next.openingHours, current.openingHours);

    const zoneGuard: AppResultAsync<void, ConflictAppError | InfrastructureAppError> = isZoneChanged
      ? hasFutureLiveBookings(this.deps, { scope, locationId: current.id, now }).andThen(
          (hasLive) => (hasLive ? errAsync(timeZoneLocked()) : okAsync(undefined)),
        )
      : okAsync(undefined);

    return zoneGuard
      .andThen(() =>
        isHoursChanged
          ? findNewlyAffected(this.deps, {
              scope,
              location: current,
              nextPlan: next.openingHours,
              nextZone: next.zone,
              now,
            })
          : okAsync(NO_IMPACT),
      )
      .andThen((found) =>
        (found.affected.length > 0 || found.isTruncated) && !input.acknowledgeImpact
          ? errAsync(locationImpactUnacknowledged())
          : locations
              .save(scope, {
                stored: { ...next, id: current.id, updatedAt: current.updatedAt },
                expected,
                now,
              })
              .map((saved) => {
                audit.record({
                  type: 'booking.location_updated',
                  tenantId: scope.tenantId,
                  websiteId: scope.websiteId,
                  actorId: actor.id,
                  locationId: saved.id,
                  sections: changedSections(current, next, isHoursChanged),
                  leftOpen: found.affected.length,
                });
                return saved;
              }),
      )
      .andThen((saved) =>
        countFutureBookings(this.deps, { scope, locationId: saved.id, now }).map((count) =>
          toLocationView(saved, scope.websiteId, count),
        ),
      );
  }
}
