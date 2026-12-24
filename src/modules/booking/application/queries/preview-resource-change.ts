import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { Result, errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { resourceNotFound } from '../../domain/errors/booking-errors';
import { parseBookableResourceId } from '../../domain/models/ids';
import { toImpactView } from '../services/booking-impact';
import { currentInstant } from '../services/clock-instant';
import { parseResourceInput } from '../services/parse-resource-input';
import { impactOfChange } from '../services/resource-impact';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { ResourceAdminDependencies } from '../booking-dependencies';
import type { BookingImpactView } from '../contracts/location-views';
import type { PreviewResourceChangeInput } from '../contracts/resource-inputs';

export type PreviewResourceChangeError =
  BookingAccessError | ValidationAppError | NotFoundAppError | InfrastructureAppError;

export class PreviewResourceChange {
  constructor(private readonly deps: ResourceAdminDependencies) {}

  execute(
    input: PreviewResourceChangeInput,
  ): AppResultAsync<BookingImpactView, PreviewResourceChangeError> {
    const { access, resources, clock } = this.deps;
    const now = currentInstant(clock);

    return access
      .authorizeWebsite('booking.configure', input.websiteId)
      .andThen(({ scope }) =>
        Result.combine([
          parseBookableResourceId(input.resourceId),
          parseResourceInput(input.resource),
        ]).asyncAndThen(([id, next]) =>
          resources
            .findById(scope, id)
            .andThen((resource) =>
              resource === null
                ? errAsync(resourceNotFound())
                : impactOfChange(this.deps, { scope, resource, next, now }),
            ),
        ),
      )
      .map(toImpactView);
  }
}
