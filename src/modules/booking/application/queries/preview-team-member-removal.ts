import type { AppResultAsync } from '@lib/result';

import { toImpactView } from '../services/booking-impact';
import { currentInstant } from '../services/clock-instant';
import { previewLeavingTeam } from '../services/leave-team';
import { loadManagedEmployee } from '../services/team-access';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { TeamDependencies } from '../booking-dependencies';
import type { BookingImpactView } from '../contracts/location-views';
import type { PreviewTeamMemberRemovalInput } from '../contracts/team-inputs';
import type { CalendarChangeError } from '../services/employee-calendar-change';

export type PreviewTeamMemberRemovalError = BookingAccessError | CalendarChangeError;

export class PreviewTeamMemberRemoval {
  constructor(private readonly deps: TeamDependencies) {}

  execute(
    input: PreviewTeamMemberRemovalInput,
  ): AppResultAsync<BookingImpactView, PreviewTeamMemberRemovalError> {
    const now = currentInstant(this.deps.clock);
    return this.deps.access
      .authorizeWebsite('booking.configure', input.websiteId)
      .andThen(({ scope }) => loadManagedEmployee(this.deps, scope, input.employeeId))
      .andThen(({ scope, employee, location }) =>
        previewLeavingTeam(this.deps, { scope, employee, location, now }),
      )
      .map(toImpactView);
  }
}
