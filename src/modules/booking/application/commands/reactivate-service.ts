import type {
  ConflictAppError,
  InfrastructureAppError,
  NotFoundAppError,
  ValidationAppError,
} from '@lib/errors';
import { Result, errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { serviceStale } from '../../domain/errors/booking-errors';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { withinActorLimit } from '../services/limit-actor';
import { loadServiceAtLocation } from '../services/load-service-at-location';
import { loadSavedServiceView } from '../services/load-service-view';
import { parseVersion } from '../services/parse-version';
import { withoutSettingVersion } from '../services/service-definition';
import { parseScope } from '../services/service-impact';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { ReactivateServiceInput } from '../contracts/service-inputs';
import type { ServiceView } from '../contracts/service-views';
import type { ActorLimitError } from '../services/limit-actor';

export type ReactivateServiceError =
  | BookingAccessError
  | ActorLimitError
  | ValidationAppError
  | NotFoundAppError
  | ConflictAppError
  | InfrastructureAppError;

export class ReactivateService {
  constructor(private readonly deps: ServiceAdminDependencies) {}

  execute(input: ReactivateServiceInput): AppResultAsync<ServiceView, ReactivateServiceError> {
    const { access, services, audit, clock } = this.deps;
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
          parseScope(input.scope),
          parseVersion('expectedVersion', input.expectedVersion),
          parseVersion('expectedSettingVersion', input.expectedSettingVersion),
        ]).asyncAndThen(([opening, version, settingVersion]) =>
          loadServiceAtLocation(this.deps, scope, input).andThen(
            ({ service, location, setting }) => {
              const isAll = opening === 'all';
              if (isAll ? service.updatedAt !== version : setting.updatedAt !== settingVersion) {
                return errAsync(serviceStale());
              }
              return services
                .save(scope, {
                  service: isAll
                    ? { stored: { ...service, isActive: true }, expected: version }
                    : null,
                  setting: isAll
                    ? null
                    : {
                        serviceId: service.id,
                        stored: { ...withoutSettingVersion(setting), isActive: true },
                        expected: settingVersion,
                      },
                  cancellations: [],
                  now,
                })
                .andThen((saved) => {
                  audit.record({
                    type: 'booking.service_reactivated',
                    tenantId: scope.tenantId,
                    websiteId: scope.websiteId,
                    actorId: actor.id,
                    serviceId: saved.id,
                    locationId: location.id,
                    scope: opening,
                  });
                  return loadSavedServiceView(this.deps, { scope, service: saved, location, now });
                });
            },
          ),
        ),
      );
  }
}
