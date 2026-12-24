import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { RESOURCE_TYPES } from '../../domain/models/bookable-resource';
import { MAX_RESOURCES_PER_WEBSITE } from '../booking-limits';
import { SERVICE_LIMITS } from '../contracts/booking-constraints';
import { loadLocation } from '../services/load-service-at-location';
import { qualificationsOf, toResourceOption } from '../services/service-resources';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { GetServiceFormOptionsInput } from '../contracts/service-inputs';
import type { ServiceFormOptionsView } from '../contracts/service-views';

/** What a service can name as a resource: everything but an employee, who is asked for by qualification. */
const PHYSICAL = RESOURCE_TYPES.filter((type) => type !== 'employee');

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
          resources.list(scope, {
            servingLocationId: location.id,
            types: PHYSICAL,
            // One more than is offered: it tells a full list from a cut one.
            limit: MAX_RESOURCES_PER_WEBSITE + 1,
          }),
          resources.list(scope, { types: ['employee'], limit: SERVICE_LIMITS.listMax + 1 }),
        ] as const).map(([known, use, serving, employees]): ServiceFormOptionsView => ({
          categories: known.categories,
          isTruncated:
            known.isTruncated ||
            use.isTruncated ||
            serving.length > MAX_RESOURCES_PER_WEBSITE ||
            employees.length > SERVICE_LIMITS.listMax,
          qualifications: qualificationsOf(employees),
          resources: serving
            .slice(0, MAX_RESOURCES_PER_WEBSITE)
            .map((resource) => toResourceOption(resource, use.counts)),
        })),
      ),
    );
  }
}
