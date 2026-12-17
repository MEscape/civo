import { Result, errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { resourceNotFound } from '../../domain/errors/booking-errors';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { changeCalendar } from '../services/employee-calendar-change';
import { withinActorLimit } from '../services/limit-actor';
import { parseEmployeeCalendar } from '../services/parse-employee-calendar';
import { parseVersion } from '../services/parse-version';
import { loadOwnEmployee } from '../services/team-access';
import { toTeamMemberView } from '../services/team-views';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { TeamDependencies } from '../booking-dependencies';
import type { SaveOwnProfileInput } from '../contracts/team-inputs';
import type { TeamMemberView } from '../contracts/team-views';
import type { CalendarChangeError } from '../services/employee-calendar-change';
import type { ActorLimitError } from '../services/limit-actor';

export type SaveOwnProfileError = BookingAccessError | ActorLimitError | CalendarChangeError;

export class SaveOwnProfile {
  constructor(private readonly deps: TeamDependencies) {}

  execute(input: SaveOwnProfileInput): AppResultAsync<TeamMemberView, SaveOwnProfileError> {
    const { access, audit } = this.deps;
    const now = currentInstant(this.deps.clock);

    return access
      .authorizeWebsite('booking.profile.own', input.websiteId)
      .andThen((authorized) =>
        withinActorLimit(this.deps, BOOKING_RATE_LIMITS.employeeActor, authorized.actor).map(
          () => authorized,
        ),
      )
      .andThen((authorized) =>
        loadOwnEmployee(this.deps, authorized).andThen((context) => {
          if (context === null) {
            return errAsync(resourceNotFound());
          }
          return Result.combine([
            parseEmployeeCalendar(input),
            parseVersion('expectedVersion', input.expectedVersion),
          ])
            .asyncAndThen(([next, expected]) =>
              changeCalendar(this.deps, {
                scope: context.scope,
                employee: context.employee,
                location: context.location,
                next,
                expected,
                now,
                acknowledgeImpact: input.acknowledgeImpact,
                byManager: false,
                actorId: authorized.actor.id,
              }),
            )
            .map(({ saved, parts, leftOpen }) => {
              audit.record({
                type: 'booking.team_member_updated',
                actorId: authorized.actor.id,
                tenantId: context.scope.tenantId,
                websiteId: context.scope.websiteId,
                resourceId: saved.id,
                locationId: saved.locationId,
                memberId: authorized.actor.id,
                parts,
                leftOpen,
              });
              return toTeamMemberView(saved, {
                websiteId: context.scope.websiteId,
                location: context.location,
                name: undefined,
                knownQualifications: [],
                places: context.places,
              });
            });
        }),
      );
  }
}
