import type { InfrastructureAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { canServeRequirement } from '../../domain/assignment/assignment-eligibility';
import { scheduleTooLarge } from '../../domain/errors/booking-errors';
import { openDemandOf } from '../../domain/scheduling/open-demand';
import { MAX_BLOCKING_BOOKINGS_PER_QUERY } from '../booking-limits';

import type { BookableResource } from '../../domain/models/bookable-resource';
import type { Booking } from '../../domain/models/booking';
import type { BookableResourceId } from '../../domain/models/ids';
import type { BookingLocationFacts } from '../../domain/ports/booking-location.repository';
import type { BookingScope, StoredBooking } from '../../domain/ports/booking.repository';
import type { OpenDemand } from '../../domain/scheduling/open-demand';
import type { ResourceSchedule } from '../../domain/scheduling/scheduling-types';
import type { Instant } from '../../domain/time/instant';
import type { BookingDependencies, BookingFlowDependencies } from '../booking-dependencies';

type Reads = Pick<BookingDependencies | BookingFlowDependencies, 'bookings'>;

export function loadOpenBookings(
  deps: Reads,
  around: {
    readonly scope: BookingScope;
    readonly location: BookingLocationFacts;
    readonly now: Instant;
    readonly except: ReadonlyArray<Booking['id']>;
  },
): AppResultAsync<
  readonly StoredBooking[],
  InfrastructureAppError | ReturnType<typeof scheduleTooLarge>
> {
  const { scope, location, now, except } = around;
  return deps.bookings
    .listOpen(scope, {
      now,
      locationId: location.id,
      limit: MAX_BLOCKING_BOOKINGS_PER_QUERY + 1,
    })
    .andThen((open) =>
      open.length > MAX_BLOCKING_BOOKINGS_PER_QUERY
        ? err(scheduleTooLarge())
        : ok(open.filter(({ booking }) => !except.includes(booking.id))),
    );
}

export function openDemandsOf(
  open: readonly StoredBooking[],
  team: {
    readonly employees: readonly BookableResource[];
    readonly schedules: ReadonlyMap<BookableResourceId, ResourceSchedule>;
  },
): OpenDemand[] {
  return open.flatMap(({ booking, placement }) =>
    booking.assignments.flatMap((unit) => {
      const requirement = placement.snapshot?.requirements[unit.requirementIndex];
      if (
        unit.resourceId !== null ||
        unit.resourceType !== 'employee' ||
        requirement === undefined
      ) {
        return [];
      }
      const candidates = team.employees
        .filter((employee) => canServeRequirement(employee, requirement, booking.locationId))
        .flatMap(({ id }) => {
          const schedule = team.schedules.get(id);
          return schedule === undefined ? [] : [schedule];
        });
      return [openDemandOf(unit.occupied, candidates)];
    }),
  );
}
