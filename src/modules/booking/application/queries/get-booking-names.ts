import type { InfrastructureAppError } from '@lib/errors';
import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { formatLocalDate } from '../../domain/time/local-date';
import { localDateOf } from '../../domain/time/time-zone';
import {
  MAX_LOCATIONS_NAMED,
  MAX_RESOURCES_PER_WEBSITE,
  MAX_SERVICES_NAMED,
} from '../booking-limits';
import { currentInstant } from '../services/clock-instant';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { WebsiteTargetInput } from '../contracts/booking-inputs';
import type { BookingNamesView } from '../contracts/booking-views';

export type GetBookingNamesError = BookingAccessError | InfrastructureAppError;

const byName = <T extends { readonly name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

export class GetBookingNames {
  constructor(private readonly deps: EmployeeAreaDependencies) {}

  execute(input: WebsiteTargetInput): AppResultAsync<BookingNamesView, GetBookingNamesError> {
    const now = currentInstant(this.deps.clock);
    return this.deps.access.authorizeWebsite('booking.read', input.websiteId).andThen(({ scope }) =>
      ResultAsync.combine([
        this.deps.locationAdmin.listNames(scope, MAX_LOCATIONS_NAMED),
        this.deps.serviceAdmin.listNames(scope, MAX_SERVICES_NAMED),
        this.deps.resources.listSummaries(scope, MAX_RESOURCES_PER_WEBSITE),
      ] as const).map(([listedLocations, namedServices, listedResources]): BookingNamesView => ({
        locations: listedLocations.locations
          .map(({ id, name, zone }) => ({
            id,
            name,
            timeZone: zone,
            today: formatLocalDate(localDateOf(now, zone)),
          }))
          .sort(byName),
        services: namedServices.services.map(({ id, name }) => ({ id, name })),
        resources: listedResources.resources
          .map(({ id, name, type }) => ({ id, name, type }))
          .sort(byName),
        isTruncated:
          listedLocations.isTruncated || namedServices.isTruncated || listedResources.isTruncated,
      })),
    );
  }
}
