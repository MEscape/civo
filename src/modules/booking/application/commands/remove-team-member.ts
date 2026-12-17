import type { AppResultAsync } from '@lib/result';

import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { leaveTeam } from '../services/leave-team';
import { withinActorLimit } from '../services/limit-actor';
import { parseVersion } from '../services/parse-version';
import { loadManagedEmployee } from '../services/team-access';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { TeamDependencies } from '../booking-dependencies';
import type { RemoveTeamMemberInput } from '../contracts/team-inputs';
import type { TeamLeftView } from '../contracts/team-views';
import type { CalendarChangeError } from '../services/employee-calendar-change';
import type { ActorLimitError } from '../services/limit-actor';

export type RemoveTeamMemberError = BookingAccessError | ActorLimitError | CalendarChangeError;

export class RemoveTeamMember {
  constructor(private readonly deps: TeamDependencies) {}

  execute(input: RemoveTeamMemberInput): AppResultAsync<TeamLeftView, RemoveTeamMemberError> {
    const { access, audit } = this.deps;
    const now = currentInstant(this.deps.clock);

    return access
      .authorizeWebsite('booking.configure', input.websiteId)
      .andThen((authorized) =>
        withinActorLimit(this.deps, BOOKING_RATE_LIMITS.staffActor, authorized.actor).map(
          () => authorized,
        ),
      )
      .andThen(({ actor, scope }) =>
        loadManagedEmployee(this.deps, scope, input.employeeId).andThen(({ employee, location }) =>
          parseVersion('expectedVersion', input.expectedVersion)
            .asyncAndThen((expected) =>
              leaveTeam(this.deps, {
                scope,
                employee,
                location,
                expected,
                now,
                acknowledgeImpact: input.acknowledgeImpact,
                actorId: actor.id,
              }),
            )
            .map(({ saved, released }) => {
              audit.record({
                type: 'booking.team_member_removed',
                actorId: actor.id,
                tenantId: scope.tenantId,
                websiteId: scope.websiteId,
                resourceId: saved.id,
                locationId: saved.locationId,
                memberId: saved.actorId,
                leftOpen: released,
              });
              return {
                websiteId: scope.websiteId,
                employeeId: saved.id,
                releasedBookings: released,
              };
            }),
        ),
      );
  }
}
