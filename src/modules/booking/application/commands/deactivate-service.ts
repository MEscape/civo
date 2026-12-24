import type { Actor } from '@modules/auth';

import type {
  ConflictAppError,
  InfrastructureAppError,
  NotFoundAppError,
  ValidationAppError,
} from '@lib/errors';
import { combine, err, errAsync, ok, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { unique } from '@lib/utils';

import { bookingDataInvalid, serviceStale } from '../../domain/errors/booking-errors';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { announce } from '../services/announce';
import { currentInstant } from '../services/clock-instant';
import { cancellationsFor } from '../services/closing-resolutions';
import { withinActorLimit } from '../services/limit-actor';
import { loadServiceAtLocation } from '../services/load-service-at-location';
import { loadSavedServiceView } from '../services/load-service-view';
import { parseClosing } from '../services/parse-closing';
import { withoutSettingVersion } from '../services/service-definition';
import { findServiceBookings } from '../services/service-impact';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingChange, BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { Instant } from '../../domain/time/instant';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { DeactivateServiceInput } from '../contracts/service-inputs';
import type { ServiceView } from '../contracts/service-views';
import type { ActorLimitError } from '../services/limit-actor';
import type { ServiceAtLocation } from '../services/load-service-at-location';
import type { Closing } from '../services/parse-closing';

export type DeactivateServiceError =
  | BookingAccessError
  | ActorLimitError
  | ValidationAppError
  | NotFoundAppError
  | ConflictAppError
  | InfrastructureAppError;

interface Cancellation {
  readonly change: BookingChange;
  readonly place: StoredLocation;
}

export class DeactivateService {
  constructor(private readonly deps: ServiceAdminDependencies) {}

  execute(input: DeactivateServiceInput): AppResultAsync<ServiceView, DeactivateServiceError> {
    const now = currentInstant(this.deps.clock);

    return this.deps.access
      .authorizeWebsite('booking.configure', input.websiteId)
      .andThen(withinActorLimit(this.deps, BOOKING_RATE_LIMITS.staffActor))
      .andThen(({ actor, scope }) =>
        parseClosing(input).asyncAndThen((closing) =>
          loadServiceAtLocation(this.deps, scope, input).andThen((found) =>
            this.close({ actor, scope, found, closing, now }),
          ),
        ),
      );
  }

  private close(request: {
    readonly actor: Actor;
    readonly scope: BookingScope;
    readonly found: ServiceAtLocation;
    readonly closing: Closing;
    readonly now: Instant;
  }): AppResultAsync<ServiceView, DeactivateServiceError> {
    const { actor, scope, found, closing, now } = request;
    const { service, location, setting } = found;
    const isAll = closing.scope === 'all';
    const isStale = isAll
      ? service.updatedAt !== closing.version
      : setting.updatedAt !== closing.settingVersion;
    if (isStale) {
      return errAsync(serviceStale());
    }

    return this.decide(request).andThen(({ cancellations, leftOpen }) =>
      this.deps.services
        .save(scope, {
          service: isAll
            ? { stored: { ...service, isActive: false }, expected: closing.version }
            : null,
          setting: isAll
            ? null
            : {
                serviceId: service.id,
                stored: { ...withoutSettingVersion(setting), isActive: false },
                expected: closing.settingVersion,
              },
          cancellations: cancellations.map(({ change }) => change),
          now,
        })
        .andThen((saved) => {
          this.deps.audit.record({
            type: 'booking.service_deactivated',
            tenantId: scope.tenantId,
            websiteId: scope.websiteId,
            actorId: actor.id,
            serviceId: saved.id,
            locationId: location.id,
            scope: closing.scope,
            cancelled: cancellations.length,
            leftOpen,
          });
          for (const { change, place } of cancellations) {
            announce(this.deps, {
              kind: 'cancelled',
              stored: { ...change.stored, tenantId: scope.tenantId },
              location: place,
              websiteId: scope.websiteId,
            });
          }
          return loadSavedServiceView(this.deps, { scope, service: saved, location, now });
        }),
    );
  }

  /**
   * The bookings to cancel, each with the place its visitor is told about. The places are read before
   * anything is written: once the service is closed, nothing may fail that a visitor has to hear of.
   */
  private decide(request: {
    readonly scope: BookingScope;
    readonly found: ServiceAtLocation;
    readonly closing: Closing;
    readonly now: Instant;
  }): AppResultAsync<
    { readonly cancellations: readonly Cancellation[]; readonly leftOpen: number },
    DeactivateServiceError
  > {
    const { scope, found, closing, now } = request;
    if (closing.mode === 'block-new') {
      return okAsync({ cancellations: [], leftOpen: 0 });
    }
    const { service, location } = found;
    return findServiceBookings(this.deps, {
      scope,
      serviceId: service.id,
      locationId: location.id,
      closing: closing.scope,
      now,
    })
      .andThen(({ stored, isTruncated }) =>
        cancellationsFor({
          service,
          bookings: stored,
          isTruncated,
          decided: closing.decided,
          now,
        }),
      )
      .andThen(({ changes, leftOpen }) =>
        this.withPlaces(scope, changes).map((cancellations) => ({ cancellations, leftOpen })),
      );
  }

  private withPlaces(
    scope: BookingScope,
    changes: readonly BookingChange[],
  ): AppResultAsync<Cancellation[], InfrastructureAppError> {
    const placeOf = (change: BookingChange) => change.stored.booking.locationId;
    return this.deps.locations.findByIds(scope, unique(changes.map(placeOf))).andThen((places) =>
      combine(
        changes.map((change) => {
          const place = places.get(placeOf(change));
          return place === undefined
            ? err(bookingDataInvalid('booking location'))
            : ok({ change, place });
        }),
      ),
    );
  }
}
