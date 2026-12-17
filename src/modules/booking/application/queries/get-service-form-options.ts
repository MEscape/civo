import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { SERVICE_LIMITS } from '../contracts/booking-constraints';
import { loadLocation } from '../services/load-service-at-location';
import {
  loadResourcesServing,
  qualificationsOf,
  toResourceOption,
} from '../services/service-resources';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { GetServiceFormOptionsInput } from '../contracts/service-inputs';
import type { ServiceFormOptionsView } from '../contracts/service-views';

export type GetServiceFormOptionsError =
  BookingAccessError | ValidationAppError | NotFoundAppError | InfrastructureAppError;

export class GetServiceFormOptions {
  constructor(private readonly deps: ServiceAdminDependencies) {}

  execute(
    input: GetServiceFormOptionsInput,
  ): AppResultAsync<ServiceFormOptionsView, GetServiceFormOptionsError> {
    const { access, services, resources } = this.deps;

    return access.authorizeWebsite('booking.configure', input.websiteId).andThen(({ scope }) =>
      loadLocation(this.deps, scope, input.locationId).andThen((location) =>
        ResultAsync.combine([
          services.listCategories(scope, SERVICE_LIMITS.listMax),
          services.countResourceUse(scope, SERVICE_LIMITS.listMax),
          loadResourcesServing(this.deps, scope, location.id),
          resources.list(scope, { types: ['employee'], limit: SERVICE_LIMITS.listMax }),
        ] as const).map(([known, use, serving, employees]): ServiceFormOptionsView => ({
          categories: known.categories,
          isTruncated: known.isTruncated || use.isTruncated,
          qualifications: qualificationsOf(employees),
          resources: serving
            .filter((resource) => resource.type !== 'employee')
            .map((resource) => toResourceOption(resource, use.counts)),
        })),
      ),
    );
  }
}
