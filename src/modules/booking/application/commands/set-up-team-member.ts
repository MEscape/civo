import type {
  ConflictAppError,
  InfrastructureAppError,
  NotFoundAppError,
  ValidationAppError,
} from '@lib/errors';
import { Result, ResultAsync, errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import {
  BOOKING_VALIDATION_CODES as CODES,
  fieldValidationFailed,
  locationNotFound,
} from '../../domain/errors/booking-errors';
import { parseActorId, parseBookingLocationId } from '../../domain/models/ids';
import { RESOURCE_LIMITS } from '../contracts/booking-constraints';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { withinActorLimit } from '../services/limit-actor';
import { placesOf } from '../services/team-access';
import { toTeamMemberView } from '../services/team-views';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { TeamDependencies } from '../booking-dependencies';
import type { SetUpTeamMemberInput } from '../contracts/team-inputs';
import type { TeamMemberView } from '../contracts/team-views';
import type { ActorLimitError } from '../services/limit-actor';

export type SetUpTeamMemberError =
  | BookingAccessError
  | ActorLimitError
  | ValidationAppError
  | NotFoundAppError
  | ConflictAppError
  | InfrastructureAppError;

export class SetUpTeamMember {
  constructor(private readonly deps: TeamDependencies) {}

  execute(input: SetUpTeamMemberInput): AppResultAsync<TeamMemberView, SetUpTeamMemberError> {
    const { access, locations, team, directory, audit } = this.deps;
    const now = currentInstant(this.deps.clock);

    return access
      .authorizeWebsite('booking.configure', input.websiteId)
      .andThen((authorized) =>
        withinActorLimit(this.deps, BOOKING_RATE_LIMITS.staffActor, authorized.actor).map(
          () => authorized,
        ),
      )
      .andThen(({ actor, scope }) =>
        Result.combine([
          parseBookingLocationId(input.locationId),
          parseActorId(input.actorId),
        ]).asyncAndThen(([locationId, memberId]) =>
          ResultAsync.combine([
            locations.findById(scope, locationId),
            directory.findEmployee(scope.websiteId, memberId),
            placesOf(this.deps, scope),
          ] as const).andThen(([location, member, places]) => {
            if (location === null) {
              return errAsync(locationNotFound());
            }
            if (member === null) {
              return errAsync(fieldValidationFailed('actorId', CODES.idInvalid));
            }
            return team
              .create(
                scope,
                {
                  actorId: member.id,
                  name: member.name.slice(0, RESOURCE_LIMITS.nameMax).trim() || member.id,
                  locationId: location.id,
                  skills: [],
                  isActive: true,
                  availability: null,
                  coverage: [],
                  notice: ['setup'],
                },
                now,
              )
              .map((employee) => {
                audit.record({
                  type: 'booking.team_member_set_up',
                  actorId: actor.id,
                  tenantId: scope.tenantId,
                  websiteId: scope.websiteId,
                  resourceId: employee.id,
                  locationId: location.id,
                  memberId: member.id,
                });
                return toTeamMemberView(employee, {
                  websiteId: scope.websiteId,
                  location,
                  name: member.name,
                  knownQualifications: [],
                  places,
                });
              });
          }),
        ),
      );
  }
}
