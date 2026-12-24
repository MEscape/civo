import type { Actor } from '@modules/auth';

import { Result, err, errAsync, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import {
  BOOKING_VALIDATION_CODES as CODES,
  fieldValidationFailed,
  locationNotFound,
} from '../../domain/errors/booking-errors';
import { parseBookingLocationId } from '../../domain/models/ids';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { planLeaving } from '../services/leave-team';
import { withinActorLimit } from '../services/limit-actor';
import { parseVersion } from '../services/parse-version';
import { recordWithdrawn } from '../services/record-withdrawn';
import { loadManagedEmployee } from '../services/team-access';
import { toTeamMemberView } from '../services/team-views';

import type { BookingLocationId } from '../../domain/models/ids';
import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { StoredLocation } from '../../domain/ports/location-admin.repository';
import type { Instant } from '../../domain/time/instant';
import type { TeamDependencies } from '../booking-dependencies';
import type { MoveTeamMemberInput } from '../contracts/team-inputs';
import type { TeamMemberView } from '../contracts/team-views';
import type { CalendarChangeError } from '../services/employee-calendar-change';
import type { ActorLimitError } from '../services/limit-actor';
import type { EmployeeContext } from '../services/team-access';

export type MoveTeamMemberError = BookingAccessError | ActorLimitError | CalendarChangeError;

export class MoveTeamMember {
  constructor(private readonly deps: TeamDependencies) {}

  execute(input: MoveTeamMemberInput): AppResultAsync<TeamMemberView, MoveTeamMemberError> {
    const now = currentInstant(this.deps.clock);

    return this.deps.access
      .authorizeWebsite('booking.configure', input.websiteId)
      .andThen(withinActorLimit(this.deps, BOOKING_RATE_LIMITS.staffActor))
      .andThen(({ actor, scope }) =>
        Result.combine([
          parseBookingLocationId(input.locationId),
          parseVersion('expectedVersion', input.expectedVersion),
        ]).asyncAndThen(([targetId, expected]) =>
          loadManagedEmployee(this.deps, scope, input.employeeId).andThen((context) =>
            this.findTarget(scope, context, targetId).andThen((target) =>
              this.move({
                actor,
                context,
                target,
                expected,
                now,
                acknowledgeImpact: input.acknowledgeImpact,
              }),
            ),
          ),
        ),
      );
  }

  private findTarget(
    scope: BookingScope,
    { employee }: EmployeeContext,
    targetId: BookingLocationId,
  ): AppResultAsync<StoredLocation, MoveTeamMemberError> {
    return targetId === employee.locationId
      ? errAsync(fieldValidationFailed('locationId', CODES.idInvalid))
      : this.deps.locations
          .findById(scope, targetId)
          .andThen((target) => (target === null ? err(locationNotFound()) : ok(target)));
  }

  private move(request: {
    readonly actor: Actor;
    readonly context: EmployeeContext;
    readonly target: StoredLocation;
    readonly expected: Instant;
    readonly now: Instant;
    readonly acknowledgeImpact: boolean;
  }): AppResultAsync<TeamMemberView, MoveTeamMemberError> {
    const { actor, context, target, expected, now, acknowledgeImpact } = request;
    const { scope, employee, location, places } = context;
    const { audit, team } = this.deps;

    return planLeaving(this.deps, {
      scope,
      employee,
      location,
      expected,
      now,
      acknowledgeImpact,
      actorId: actor.id,
    })
      .andThen((leave) =>
        team.move(scope, {
          leave,
          create: {
            actorId: employee.actorId,
            name: employee.name,
            locationId: target.id,
            skills: employee.skills,
            isActive: true,
            availability: null,
            coverage: [],
            notice: ['setup'],
          },
          now,
        }),
      )
      .map(({ left, created, withdrawn }) => {
        recordWithdrawn(audit, { scope, actorId: actor.id, resourceId: left.id }, withdrawn);
        audit.record({
          type: 'booking.team_member_moved',
          actorId: actor.id,
          tenantId: scope.tenantId,
          websiteId: scope.websiteId,
          resourceId: left.id,
          newResourceId: created.id,
          locationId: target.id,
          memberId: employee.actorId,
          leftOpen: withdrawn.length,
        });
        return toTeamMemberView(created, {
          websiteId: scope.websiteId,
          location: target,
          name: employee.name,
          knownQualifications: [],
          places,
        });
      });
  }
}
