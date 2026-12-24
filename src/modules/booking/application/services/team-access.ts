import type { ActorId } from '@modules/auth';

import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { ResultAsync, errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { unique } from '@lib/utils';

import { resourceNotFound } from '../../domain/errors/booking-errors';
import { parseBookableResourceId } from '../../domain/models/ids';
import { MAX_LOCATIONS_NAMED, MAX_RESOURCES_PER_WEBSITE } from '../booking-limits';

import { locationOfEmployee } from './employee-calendar-change';

import type { BookingLocationId, WebsiteId } from '../../domain/models/ids';
import type {
  BookingAccessError,
  BookingAccessScope,
} from '../../domain/ports/booking-access.port';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { StoredEmployee } from '../../domain/ports/team.repository';
import type { TeamDependencies } from '../booking-dependencies';

export interface PlaceOption {
  readonly id: BookingLocationId;
  readonly name: string;
}

export interface EmployeeContext {
  readonly scope: BookingScope;
  readonly employee: StoredEmployee;
  readonly location: StoredLocation;
  readonly places: readonly PlaceOption[];
}

export function placesOf(
  deps: Pick<TeamDependencies, 'locations'>,
  scope: BookingScope,
): AppResultAsync<
  { readonly places: readonly PlaceOption[]; readonly isTruncated: boolean },
  InfrastructureAppError
> {
  return deps.locations.listNames(scope, MAX_LOCATIONS_NAMED).map(({ locations, isTruncated }) => ({
    places: locations.map(({ id, name }) => ({ id, name })),
    isTruncated,
  }));
}

export function coverageRulesOf(context: Pick<EmployeeContext, 'employee' | 'places'>) {
  return {
    home: context.employee.locationId,
    locationIds: new Set<BookingLocationId>(context.places.map(({ id }) => id)),
  };
}

/** The places to choose from, and every one the employee already covers, listed or not. */
function placesFor(
  deps: Pick<TeamDependencies, 'locations'>,
  scope: BookingScope,
  { coverage }: StoredEmployee,
): AppResultAsync<PlaceOption[], InfrastructureAppError> {
  return placesOf(deps, scope).andThen(({ places }) => {
    const listed = new Set(places.map(({ id }) => id));
    const unlisted = unique(coverage.map(({ locationId }) => locationId)).filter(
      (id) => !listed.has(id),
    );
    return unlisted.length === 0
      ? okAsync([...places])
      : deps.locations
          .findByIds(scope, unlisted)
          .map((found) => [
            ...places,
            ...[...found.values()].map(({ id, name }) => ({ id, name })),
          ]);
  });
}

function withPlaces(
  deps: Pick<TeamDependencies, 'locations'>,
  scope: BookingScope,
  employee: StoredEmployee,
): AppResultAsync<EmployeeContext, NotFoundAppError | InfrastructureAppError> {
  return ResultAsync.combine([
    locationOfEmployee(deps, scope, employee),
    placesFor(deps, scope, employee),
  ] as const).map(([location, places]) => ({ scope, employee, location, places }));
}

export function loadManagedEmployee(
  deps: Pick<TeamDependencies, 'team' | 'locations'>,
  scope: BookingScope,
  rawId: string,
): AppResultAsync<EmployeeContext, ValidationAppError | NotFoundAppError | InfrastructureAppError> {
  return parseBookableResourceId(rawId).asyncAndThen((id) =>
    deps.team
      .findById(scope, id)
      .andThen((employee) => (employee === null ? errAsync(resourceNotFound()) : okAsync(employee)))
      .andThen((employee) => withPlaces(deps, scope, employee)),
  );
}

export function loadOwnEmployee(
  deps: Pick<TeamDependencies, 'team' | 'locations'>,
  { actor, scope }: Pick<BookingAccessScope, 'actor' | 'scope'>,
): AppResultAsync<EmployeeContext | null, NotFoundAppError | InfrastructureAppError> {
  return deps.team
    .findOfActor(scope, actor.id)
    .andThen((employee) => (employee === null ? okAsync(null) : withPlaces(deps, scope, employee)));
}

export function employeeNames(
  deps: Pick<TeamDependencies, 'directory'>,
  websiteId: WebsiteId,
): AppResultAsync<
  { readonly names: ReadonlyMap<ActorId, string>; readonly isTruncated: boolean },
  BookingAccessError
> {
  return deps.directory.listEmployees(websiteId).map(({ members, isTruncated }) => ({
    names: new Map(members.map(({ id, name }) => [id, name])),
    isTruncated,
  }));
}

export function knownQualificationsAt(
  deps: Pick<TeamDependencies, 'team'>,
  context: EmployeeContext,
): AppResultAsync<string[], InfrastructureAppError> {
  return deps.team
    .listAt(context.scope, context.location.id, MAX_RESOURCES_PER_WEBSITE)
    .map(({ members }) =>
      unique(members.flatMap((member) => member.skills)).sort((a, b) => a.localeCompare(b)),
    );
}
