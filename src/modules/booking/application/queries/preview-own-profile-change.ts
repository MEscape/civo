import { errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { resourceNotFound } from '../../domain/errors/booking-errors';
import { toImpactView } from '../services/booking-impact';
import { currentInstant } from '../services/clock-instant';
import { previewCalendar } from '../services/employee-calendar-change';
import { parseEmployeeCalendar } from '../services/parse-employee-calendar';
import { loadOwnEmployee } from '../services/team-access';

import type { PreviewCalendarError } from './preview-team-member-change';
import type { TeamDependencies } from '../booking-dependencies';
import type { BookingImpactView } from '../contracts/location-views';
import type { PreviewOwnProfileChangeInput } from '../contracts/team-inputs';

export class PreviewOwnProfileChange {
  constructor(private readonly deps: TeamDependencies) {}

  execute(
    input: PreviewOwnProfileChangeInput,
  ): AppResultAsync<BookingImpactView, PreviewCalendarError> {
    const now = currentInstant(this.deps.clock);
    return this.deps.access
      .authorizeWebsite('booking.profile.own', input.websiteId)
      .andThen((authorized) => loadOwnEmployee(this.deps, authorized))
      .andThen((context) =>
        context === null
          ? errAsync(resourceNotFound())
          : parseEmployeeCalendar(input.calendar).asyncAndThen((next) =>
              previewCalendar(this.deps, { ...context, next, now }),
            ),
      )
      .map(toImpactView);
  }
}
