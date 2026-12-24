import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { ResultAsync, errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { locationNotFound } from '../../domain/errors/booking-errors';
import { parseBookingLocationId } from '../../domain/models/ids';
import { MAX_RESOURCES_PER_WEBSITE } from '../booking-limits';
import { employeeNames, placesOf } from '../services/team-access';
import { toTeamMemberSummary, visitorsOf } from '../services/team-views';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { TeamDependencies } from '../booking-dependencies';
import type { GetTeamInput } from '../contracts/team-inputs';
import type { TeamView } from '../contracts/team-views';

export type GetTeamError =
  BookingAccessError | ValidationAppError | NotFoundAppError | InfrastructureAppError;

export class GetTeam {
  constructor(private readonly deps: TeamDependencies) {}

  execute(input: GetTeamInput): AppResultAsync<TeamView, GetTeamError> {
    const { access, locations, team } = this.deps;

    return access.authorizeWebsite('booking.configure', input.websiteId).andThen(({ scope }) =>
      parseBookingLocationId(input.locationId).asyncAndThen((locationId) =>
        locations.findById(scope, locationId).andThen((location) => {
          if (location === null) {
            return errAsync(locationNotFound());
          }
          return ResultAsync.combine([
            team.listAt(scope, location.id, MAX_RESOURCES_PER_WEBSITE),
            team.listVisiting(scope, location.id, MAX_RESOURCES_PER_WEBSITE),
            employeeNames(this.deps, scope.websiteId),
            placesOf(this.deps, scope),
          ] as const).andThen(([listed, visiting, { names, isTruncated }, choices]) =>
            team.findActorIdsIn(scope, [...names.keys()]).map((hasCalendar): TeamView => ({
              location: { id: location.id, name: location.name },
              members: listed.members
                .map((employee) =>
                  toTeamMemberSummary(employee, {
                    location,
                    name: names.get(employee.actorId),
                    places: choices.places,
                  }),
                )
                // The list shows the name of the account, which may differ from the calendar's.
                .sort((a, b) => a.name.localeCompare(b.name)),
              moveTargets: choices.places.filter(({ id }) => id !== location.id),
              visitors: visitorsOf(visiting.members, {
                here: location.id,
                names,
                places: choices.places,
              }),
              candidates: [...names]
                .filter(([id]) => !hasCalendar.has(id))
                .map(([actorId, name]) => ({ actorId, name })),
              isTruncated:
                isTruncated || listed.isTruncated || visiting.isTruncated || choices.isTruncated,
            })),
          );
        }),
      ),
    );
  }
}
