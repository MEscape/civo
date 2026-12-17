import type { ConflictAppError, InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import { Result, errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import {
  BOOKING_VALIDATION_CODES as CODES,
  fieldValidationFailed,
  locationNotFound,
  resourceImpactUnacknowledged,
  resourceStale,
} from '../../domain/errors/booking-errors';
import { parseBookingLocationId, toBookingId } from '../../domain/models/ids';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { previewLeavingTeam } from '../services/leave-team';
import { withinActorLimit } from '../services/limit-actor';
import { parseVersion } from '../services/parse-version';
import { loadManagedEmployee } from '../services/team-access';
import { toTeamMemberView } from '../services/team-views';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { TeamDependencies } from '../booking-dependencies';
import type { MoveTeamMemberInput } from '../contracts/team-inputs';
import type { TeamMemberView } from '../contracts/team-views';
import type { CalendarChangeError } from '../services/employee-calendar-change';
import type { ActorLimitError } from '../services/limit-actor';

export type MoveTeamMemberError =
  | BookingAccessError
  | ActorLimitError
  | CalendarChangeError
  | NotFoundAppError
  | ConflictAppError
  | InfrastructureAppError;

export class MoveTeamMember {
  constructor(private readonly deps: TeamDependencies) {}

  execute(input: MoveTeamMemberInput): AppResultAsync<TeamMemberView, MoveTeamMemberError> {
    const { access, audit, locations, team } = this.deps;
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
          parseVersion('expectedVersion', input.expectedVersion),
        ]).asyncAndThen(([targetId, expected]) =>
          loadManagedEmployee(this.deps, scope, input.employeeId).andThen((context) => {
            const { employee, location } = context;
            if (targetId === employee.locationId) {
              return errAsync(fieldValidationFailed('locationId', CODES.idInvalid));
            }
            if (employee.updatedAt !== expected) {
              return errAsync(resourceStale());
            }
            return locations.findById(scope, targetId).andThen((target) => {
              if (target === null) {
                return errAsync(locationNotFound());
              }
              return previewLeavingTeam(this.deps, { scope, employee, location, now }).andThen(
                (found) => {
                  if (
                    (found.affected.length > 0 || found.isTruncated) &&
                    !input.acknowledgeImpact
                  ) {
                    return errAsync(resourceImpactUnacknowledged());
                  }
                  return team
                    .move(scope, {
                      leave: {
                        stored: { ...employee, isActive: false, coverage: [] },
                        expected,
                        withdraw: {
                          bookingIds: found.affected.map(({ bookingId }) => toBookingId(bookingId)),
                          actorId: actor.id,
                        },
                      },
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
                    })
                    .map(({ left, created, withdrawnBookingIds }) => {
                      for (const withdrawn of withdrawnBookingIds) {
                        audit.record({
                          type: 'booking.unassigned',
                          tenantId: scope.tenantId,
                          websiteId: scope.websiteId,
                          actorId: actor.id,
                          bookingId: withdrawn.bookingId,
                          serviceId: withdrawn.serviceId,
                          resourceId: left.id,
                        });
                      }
                      audit.record({
                        type: 'booking.team_member_moved',
                        actorId: actor.id,
                        tenantId: scope.tenantId,
                        websiteId: scope.websiteId,
                        resourceId: left.id,
                        newResourceId: created.id,
                        locationId: target.id,
                        memberId: employee.actorId,
                        leftOpen: withdrawnBookingIds.length,
                      });
                      return toTeamMemberView(created, {
                        websiteId: scope.websiteId,
                        location: target,
                        name: employee.name,
                        knownQualifications: [],
                        places: context.places,
                      });
                    });
                },
              );
            });
          }),
        ),
      );
  }
}
