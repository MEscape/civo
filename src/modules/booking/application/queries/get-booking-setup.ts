import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { MAX_LOCATIONS_NAMED, MAX_RESOURCES_PER_WEBSITE } from '../booking-limits';
import { SERVICE_LIMITS } from '../contracts/booking-constraints';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { WebsiteTargetInput } from '../contracts/booking-inputs';
import type { BookingSetupView } from '../contracts/service-views';

export type GetBookingSetupError = BookingAccessError;

export class GetBookingSetup {
  constructor(private readonly deps: ServiceAdminDependencies) {}

  execute(input: WebsiteTargetInput): AppResultAsync<BookingSetupView, GetBookingSetupError> {
    const { access, locations, services, resources } = this.deps;

    return access.authorizeWebsite('booking.read', input.websiteId).andThen(({ scope }) =>
      ResultAsync.combine([
        locations.listNames(scope, MAX_LOCATIONS_NAMED),
        services.listNames(scope, SERVICE_LIMITS.listMax),
        resources.listSummaries(scope, MAX_RESOURCES_PER_WEBSITE),
      ] as const).map(([listedLocations, named, listedResources]): BookingSetupView => {
        const team = listedResources.resources.filter(
          (resource) => resource.type === 'employee' && resource.isActive,
        );
        return {
          locations: listedLocations.locations.length,
          services: named.services.length,
          resources: listedResources.resources.filter((resource) => resource.type !== 'employee')
            .length,
          team: team.length,
          locationChoices: listedLocations.locations
            .map(({ id, name }) => ({ id, name }))
            .sort((a, b) => a.name.localeCompare(b.name)),
          isTruncated:
            named.isTruncated || listedLocations.isTruncated || listedResources.isTruncated,
        };
      }),
    );
  }
}
