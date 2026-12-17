import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';
import { unique } from '@lib/utils';

import {
  BOOKING_VALIDATION_CODES as CODES,
  createBookingErrorBag,
} from '../../domain/errors/booking-errors';
import { parseBookableResourceId } from '../../domain/models/ids';
import { MAX_RESOURCES_PER_WEBSITE } from '../booking-limits';

import type { ParsedLocalPart } from './parse-service-input';
import type { BookableResource } from '../../domain/models/bookable-resource';
import type { BookableResourceId, BookingLocationId } from '../../domain/models/ids';
import type { ServiceResourceLink } from '../../domain/models/service-location';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { ResourceOptionView, ServiceResourceView } from '../contracts/service-views';

export function loadResourcesServing(
  deps: Pick<ServiceAdminDependencies, 'resources'>,
  scope: BookingScope,
  locationId: BookingLocationId,
): AppResultAsync<readonly BookableResource[], InfrastructureAppError> {
  return deps.resources.list(scope, {
    servingLocationId: locationId,
    limit: MAX_RESOURCES_PER_WEBSITE,
  });
}

export function qualificationsOf(resources: readonly BookableResource[]): string[] {
  return unique(
    resources
      .filter((resource) => resource.type === 'employee')
      .flatMap((resource) => resource.skills),
  ).sort((a, b) => a.localeCompare(b));
}

export function toResourceOption(
  resource: BookableResource,
  use: ReadonlyMap<BookableResourceId, number>,
): ResourceOptionView {
  return {
    id: resource.id,
    name: resource.name,
    type: resource.type,
    capacity: resource.capacity,
    isActive: resource.isActive,
    setupMinutes: resource.setupMinutes,
    teardownMinutes: resource.teardownMinutes,
    usedByServices: use.get(resource.id) ?? 0,
  };
}

export function toServiceResources(
  links: readonly ServiceResourceLink[],
  resources: readonly BookableResource[],
  use: ReadonlyMap<BookableResourceId, number>,
): ServiceResourceView[] {
  const byId = new Map(resources.map((resource) => [resource.id, resource]));
  return links.flatMap((link) => {
    const resource = byId.get(link.resourceId);
    return resource === undefined
      ? []
      : [{ ...toResourceOption(resource, use), isRequired: link.isRequired }];
  });
}

export function linksFor(
  wanted: ParsedLocalPart['resources'],
  serving: readonly BookableResource[],
): AppResult<ServiceResourceLink[], ValidationAppError> {
  const byId = new Map(serving.map((resource) => [resource.id, resource]));
  const bag = createBookingErrorBag();
  const links: ServiceResourceLink[] = [];
  wanted.forEach(({ resourceId, isRequired }, index) => {
    const parsed = parseBookableResourceId(resourceId);
    const resource = parsed.isOk() ? byId.get(parsed.value) : undefined;
    const isChoosable = resource !== undefined && resource.type !== 'employee';
    bag.expect(isChoosable, `resources.${index}.resourceId`, CODES.resourceInvalid);
    if (isChoosable) {
      links.push({ resourceId: resource.id, resourceType: resource.type, isRequired });
    }
  });
  return bag.hasErrors ? err(bag.toError()) : ok(links);
}
