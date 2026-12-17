import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { resourceNotFound } from '../../domain/errors/booking-errors';
import { parseBookableResourceId } from '../../domain/models/ids';
import { currentInstant } from '../services/clock-instant';
import { loadResourceContext } from '../services/resource-context';
import { toResourceView } from '../services/resource-views';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { ResourceAdminDependencies } from '../booking-dependencies';
import type { GetResourceInput } from '../contracts/resource-inputs';
import type { ResourceView } from '../contracts/resource-views';

export type GetResourceError =
  BookingAccessError | ValidationAppError | NotFoundAppError | InfrastructureAppError;

export class GetResource {
  constructor(private readonly deps: ResourceAdminDependencies) {}

  execute(input: GetResourceInput): AppResultAsync<ResourceView, GetResourceError> {
    const { access, resources, clock } = this.deps;
    const now = currentInstant(clock);

    return access.authorizeWebsite('booking.read', input.websiteId).andThen(({ scope }) =>
      parseBookableResourceId(input.resourceId).asyncAndThen((id) =>
        resources.findById(scope, id).andThen((resource) =>
          resource === null
            ? errAsync(resourceNotFound())
            : loadResourceContext(this.deps, {
                scope,
                locationId: resource.locationId,
                now,
              }).map((context) =>
                toResourceView(resource, { ...context, websiteId: scope.websiteId }),
              ),
        ),
      ),
    );
  }
}
