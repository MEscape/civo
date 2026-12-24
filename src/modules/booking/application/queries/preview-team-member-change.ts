import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { Result, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { toImpactView } from '../services/booking-impact';
import { currentInstant } from '../services/clock-instant';
import { previewCalendar } from '../services/employee-calendar-change';
import { parseCoverage } from '../services/parse-coverage';
import { parseEmployeeCalendar } from '../services/parse-employee-calendar';
import { coverageRulesOf, loadManagedEmployee } from '../services/team-access';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { TeamDependencies } from '../booking-dependencies';
import type { BookingImpactView } from '../contracts/location-views';
import type { PreviewTeamMemberChangeInput } from '../contracts/team-inputs';

export type PreviewCalendarError =
  BookingAccessError | ValidationAppError | NotFoundAppError | InfrastructureAppError;

export class PreviewTeamMemberChange {
  constructor(private readonly deps: TeamDependencies) {}

  execute(
    input: PreviewTeamMemberChangeInput,
  ): AppResultAsync<BookingImpactView, PreviewCalendarError> {
    const now = currentInstant(this.deps.clock);
    return this.deps.access
      .authorizeWebsite('booking.configure', input.websiteId)
      .andThen(({ scope }) => loadManagedEmployee(this.deps, scope, input.employeeId))
      .andThen((context) =>
        Result.combine([
          parseEmployeeCalendar(input.calendar),
          input.coverage === undefined
            ? ok(undefined)
            : parseCoverage(input.coverage, coverageRulesOf(context)),
        ]).asyncAndThen(([calendar, coverage]) =>
          previewCalendar(this.deps, {
            ...context,
            next: coverage === undefined ? calendar : { ...calendar, coverage },
            now,
          }),
        ),
      )
      .map(toImpactView);
  }
}
