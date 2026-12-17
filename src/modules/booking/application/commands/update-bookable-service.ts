import type { Actor } from '@modules/auth';

import type {
  ConflictAppError,
  InfrastructureAppError,
  NotFoundAppError,
  ValidationAppError,
} from '@lib/errors';
import { Result, errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { deepEqual } from '@lib/utils';

import {
  BOOKING_VALIDATION_CODES as CODES,
  fieldValidationFailed,
  serviceSharedUnacknowledged,
  serviceStale,
} from '../../domain/errors/booking-errors';
import { isSharedElsewhere } from '../../domain/models/service-origin';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { withinActorLimit } from '../services/limit-actor';
import { loadServiceAtLocation } from '../services/load-service-at-location';
import { loadSavedServiceView, loadServiceView } from '../services/load-service-view';
import { parseServiceInput } from '../services/parse-service-input';
import { parseVersion } from '../services/parse-version';
import {
  baseOf,
  changesSharedPart,
  definitionOf,
  withoutSettingVersion,
} from '../services/service-definition';
import { linksFor, loadResourcesServing } from '../services/service-resources';

import type { ServiceLocationSetting } from '../../domain/models/service-location';
import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { UpdateServiceInput } from '../contracts/service-inputs';
import type { ServiceView } from '../contracts/service-views';
import type { ActorLimitError } from '../services/limit-actor';
import type { ServiceAtLocation } from '../services/load-service-at-location';
import type { ParsedService } from '../services/parse-service-input';

export type UpdateBookableServiceError =
  | BookingAccessError
  | ActorLimitError
  | ValidationAppError
  | NotFoundAppError
  | ConflictAppError
  | InfrastructureAppError;

export class UpdateBookableService {
  constructor(private readonly deps: ServiceAdminDependencies) {}

  execute(input: UpdateServiceInput): AppResultAsync<ServiceView, UpdateBookableServiceError> {
    const { access, clock } = this.deps;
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
          parseServiceInput(input),
          parseVersion('expectedVersion', input.expectedVersion),
          parseVersion('expectedSettingVersion', input.expectedSettingVersion),
        ]).asyncAndThen(([parsed, version, settingVersion]) =>
          loadServiceAtLocation(this.deps, scope, input).andThen((found) =>
            this.change({ actor, scope, found, now, input, parsed, version, settingVersion }),
          ),
        ),
      );
  }

  private change(request: {
    readonly actor: Actor;
    readonly scope: BookingScope;
    readonly found: ServiceAtLocation;
    readonly now: Instant;
    readonly input: UpdateServiceInput;
    readonly parsed: ParsedService;
    readonly version: Instant;
    readonly settingVersion: Instant;
  }): AppResultAsync<ServiceView, UpdateBookableServiceError> {
    const { actor, scope, found, now, input, parsed, version, settingVersion } = request;
    const { service, location, setting } = found;
    const { services, audit } = this.deps;

    if (service.updatedAt !== version || setting.updatedAt !== settingVersion) {
      return errAsync(serviceStale());
    }
    const definition = definitionOf(parsed.shared, baseOf(service));
    if (definition === null) {
      return errAsync(fieldValidationFailed('durationMinutes', CODES.durationInvalid));
    }
    const isSharedChanged = changesSharedPart(service, definition);
    if (isSharedChanged && isSharedElsewhere(service) && !input.acknowledgeShared) {
      return errAsync(serviceSharedUnacknowledged());
    }

    return loadResourcesServing(this.deps, scope, location.id)
      .andThen((serving) => linksFor(parsed.local.resources, serving))
      .andThen((links) => {
        const next: ServiceLocationSetting = {
          locationId: location.id,
          isActive: parsed.local.isActive,
          isOnlineBookable: parsed.local.isOnlineBookable,
          resources: links,
        };
        const isLocalChanged = !deepEqual(withoutSettingVersion(setting), next);
        if (!isSharedChanged && !isLocalChanged) {
          return loadServiceView(this.deps, { scope, found, now });
        }
        return services
          .save(scope, {
            service: isSharedChanged
              ? { stored: { ...service, ...definition }, expected: version }
              : null,
            setting: isLocalChanged
              ? { serviceId: service.id, stored: next, expected: settingVersion }
              : null,
            cancellations: [],
            now,
          })
          .andThen((saved) => {
            audit.record({
              type: 'booking.service_updated',
              tenantId: scope.tenantId,
              websiteId: scope.websiteId,
              actorId: actor.id,
              serviceId: saved.id,
              locationId: location.id,
              parts: [
                ...(isSharedChanged ? (['shared'] as const) : []),
                ...(isLocalChanged ? (['local'] as const) : []),
              ],
            });
            return loadSavedServiceView(this.deps, { scope, service: saved, location, now });
          });
      });
  }
}
