import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isDefined, unique } from '@lib/utils';

import {
  BOOKING_VALIDATION_CODES as CODES,
  createBookingErrorBag,
} from '../../domain/errors/booking-errors';
import { servesLocation } from '../../domain/models/bookable-resource';
import { parseBookableResourceId } from '../../domain/models/ids';

import type { ParsedLocalPart } from './parse-service-input';
import type { BookableResource } from '../../domain/models/bookable-resource';
import type { BookableResourceId, BookingLocationId } from '../../domain/models/ids';
import type { ServiceResourceLink } from '../../domain/models/service-location';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { ResourceOptionView, ServiceResourceView } from '../contracts/service-views';

/** Those of `ids` that serve the location, read by their ids: a location with many resources loses none of them. */
export function findServing(
  deps: Pick<ServiceAdminDependencies, 'resources'>,
  scope: BookingScope,
  wanted: {
    readonly locationId: BookingLocationId;
    readonly ids: readonly BookableResourceId[];
  },
): AppResultAsync<readonly BookableResource[], InfrastructureAppError> {
  return deps.resources
    .findByIds(scope, wanted.ids)
    .map((found) =>
      [...found.values()].filter((resource) => servesLocation(resource, wanted.locationId)),
    );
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

/** The links to the resources a form names; one that is unknown, elsewhere or an employee is refused at its row. */
export function resolveLinks(
  deps: Pick<ServiceAdminDependencies, 'resources'>,
  scope: BookingScope,
  asked: {
    readonly locationId: BookingLocationId;
    readonly resources: ParsedLocalPart['resources'];
  },
): AppResultAsync<ServiceResourceLink[], ValidationAppError | InfrastructureAppError> {
  const wanted = asked.resources.map(({ resourceId, isRequired }) => ({
    id: parseBookableResourceId(resourceId).unwrapOr(null),
    isRequired,
  }));
  const ids = wanted.map(({ id }) => id).filter(isDefined);
  return findServing(deps, scope, { locationId: asked.locationId, ids }).andThen((serving) => {
    const byId = new Map(serving.map((resource) => [resource.id, resource]));
    const bag = createBookingErrorBag();
    const links: ServiceResourceLink[] = [];
    wanted.forEach(({ id, isRequired }, index) => {
      const resource = id === null ? undefined : byId.get(id);
      const isChoosable = resource !== undefined && resource.type !== 'employee';
      bag.expect(isChoosable, `resources.${index}.resourceId`, CODES.resourceInvalid);
      if (isChoosable) {
        links.push({ resourceId: resource.id, resourceType: resource.type, isRequired });
      }
    });
    return bag.hasErrors ? err(bag.toError()) : ok(links);
  });
}
