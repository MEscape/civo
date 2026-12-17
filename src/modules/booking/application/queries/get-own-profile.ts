import type { InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { formatLocalDate } from '../../domain/time/local-date';
import { localDateOf } from '../../domain/time/time-zone';
import { currentInstant } from '../services/clock-instant';
import { loadOwnEmployee } from '../services/team-access';
import { toTeamMemberView } from '../services/team-views';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { TeamDependencies } from '../booking-dependencies';
import type { WebsiteTargetInput } from '../contracts/booking-inputs';
import type { OwnProfileView } from '../contracts/team-views';

export class GetOwnProfile {
  constructor(private readonly deps: TeamDependencies) {}

  execute(
    input: WebsiteTargetInput,
  ): AppResultAsync<
    OwnProfileView | null,
    BookingAccessError | NotFoundAppError | InfrastructureAppError
  > {
    return this.deps.access
      .authorizeWebsite('booking.profile.own', input.websiteId)
      .andThen((authorized) => loadOwnEmployee(this.deps, authorized))
      .map((context) =>
        context === null
          ? null
          : {
              ...toTeamMemberView(context.employee, {
                websiteId: context.scope.websiteId,
                location: context.location,
                name: undefined,
                knownQualifications: [],
                places: context.places,
              }),
              today: formatLocalDate(
                localDateOf(currentInstant(this.deps.clock), context.location.zone),
              ),
            },
      );
  }
}
