import type { InfrastructureAppError } from '@lib/errors';
import { combine, err, ok } from '@lib/result';
import type { AppResult } from '@lib/result';
import { MS_PER_MINUTE, isDefined } from '@lib/utils';

import { canServeRequirement } from '../../domain/assignment/assignment-eligibility';
import { isBlocking } from '../../domain/models/booking';
import { openDemandOf } from '../../domain/scheduling/open-demand';
import { matchResources } from '../../domain/scheduling/resource-matching';
import { workingWindowsOf } from '../../domain/scheduling/resource-windows';
import { SLOT_RULE_LIMITS } from '../../domain/scheduling/slot-rules';
import { asInstant } from '../../domain/time/instant';
import { addLocalDays } from '../../domain/time/local-date';
import { startOfLocalDay } from '../../domain/time/local-time-resolution';
import { intervalsAtDepth, intervalsOverlap } from '../../domain/time/time-interval';
import { localDateOf } from '../../domain/time/time-zone';
import { ASSIGNMENT_SELECT } from '../prisma/assignment-record-mapper';
import { RESOURCE_SELECT, toResource } from '../prisma/bookable-resource-record-mapper';
import { LOCATION_SELECT, toLocation } from '../prisma/booking-location-record-mapper';
import { BOOKING_SELECT, toStoredBooking } from '../prisma/booking-record-mapper';
import { recordMillis, toRecordInstant } from '../prisma/instant-record-mapper';
import { assignmentsOf, bookingsOf, locationsOf, resourcesOf } from '../prisma/tenant-ownership';

import type { BookableResource } from '../../domain/models/bookable-resource';
import type { BookingLocationId } from '../../domain/models/ids';
import type { NewBooking, StoredBooking } from '../../domain/ports/booking.repository';
import type { ResourceSchedule } from '../../domain/scheduling/scheduling-types';
import type { TimeInterval } from '../../domain/time/time-interval';
import type { WriteScope } from '../prisma/tenant-ownership';

async function loadOverlappingOpenBookings(
  write: WriteScope,
  booking: NewBooking['booking'],
  searchSpan: TimeInterval,
): Promise<AppResult<StoredBooking[], InfrastructureAppError>> {
  const records = await bookingsOf(write.scope, write.tx)
    .where({ locationId: booking.locationId })
    .where((row) => row.id.neq(booking.id))
    .where((row) => row.status.in(['CONFIRMED', 'HELD']))
    .where((row) => row.occupiedStart.lt(toRecordInstant(searchSpan.end)))
    .where((row) => row.occupiedEnd.gt(toRecordInstant(searchSpan.start)))
    .where((row) =>
      row.assignments.some({ resourceType: 'employee', resourceId: null, isActive: true }),
    )
    .select(...BOOKING_SELECT)
    .include('assignments', (units) => units.select(...ASSIGNMENT_SELECT))
    .all();
  return combine(records.map(toStoredBooking)).map((all) =>
    all.filter((stored) => isBlocking(stored.booking, write.now)),
  );
}

async function loadActiveEmployees(
  write: WriteScope,
  locationId: BookingLocationId,
): Promise<AppResult<BookableResource[], InfrastructureAppError>> {
  const [ownEmployees, visitingEmployees] = await Promise.all([
    resourcesOf(write.scope, write.tx)
      .where({ type: 'employee', isActive: true, locationId })
      .select(...RESOURCE_SELECT)
      .all(),
    resourcesOf(write.scope, write.tx)
      .where({ type: 'employee', isActive: true })
      .where((row) => row.locationId.neq(locationId))
      .where((row) => row.coverage.isNotNull())
      .select(...RESOURCE_SELECT)
      .all(),
  ]);
  return combine([...ownEmployees, ...visitingEmployees].map(toResource));
}

function appendBusyInterval(
  busyByEmployee: Map<string, TimeInterval[]>,
  employeeId: string,
  interval: TimeInterval,
): void {
  const list = busyByEmployee.get(employeeId) ?? [];
  list.push(interval);
  busyByEmployee.set(employeeId, list);
}

async function loadBusyByEmployee(params: {
  readonly write: WriteScope;
  readonly booking: NewBooking['booking'];
  readonly employeeIds: readonly string[];
  readonly queryRange: TimeInterval;
}): Promise<Map<string, TimeInterval[]>> {
  const { write, booking, employeeIds, queryRange } = params;
  const busyRows = await assignmentsOf(write.scope, write.tx)
    .where((unit) => unit.resourceId.in(employeeIds))
    .where({ isActive: true })
    .where((unit) => unit.bookingId.neq(booking.id))
    .where((unit) => unit.occupiedStart.lt(toRecordInstant(queryRange.end)))
    .where((unit) => unit.occupiedEnd.gt(toRecordInstant(queryRange.start)))
    .select('resourceId', 'occupiedStart', 'occupiedEnd')
    .all();

  const busyByEmployee = new Map<string, TimeInterval[]>();
  for (const row of busyRows) {
    if (row.resourceId !== null) {
      appendBusyInterval(busyByEmployee, row.resourceId, {
        start: asInstant(recordMillis(row.occupiedStart)),
        end: asInstant(recordMillis(row.occupiedEnd)),
      });
    }
  }
  for (const unit of booking.assignments) {
    if (unit.resourceType === 'employee' && unit.resourceId !== null) {
      appendBusyInterval(busyByEmployee, unit.resourceId, unit.occupied);
    }
  }
  return busyByEmployee;
}

function collectOpenDemands(params: {
  readonly bookings: readonly NewBooking[];
  readonly incomingOccupied: TimeInterval;
  readonly locationId: BookingLocationId;
  readonly employees: readonly BookableResource[];
  readonly schedules: ReadonlyMap<string, ResourceSchedule>;
}): Array<readonly string[]> {
  const { bookings, incomingOccupied, locationId, employees, schedules } = params;
  const demands: Array<readonly string[]> = [];
  for (const candidateBooking of bookings) {
    for (const unit of candidateBooking.booking.assignments) {
      if (
        unit.resourceType !== 'employee' ||
        unit.resourceId !== null ||
        !intervalsOverlap(unit.occupied, incomingOccupied)
      ) {
        continue;
      }
      const requirement = candidateBooking.placement.snapshot?.requirements[unit.requirementIndex];
      if (requirement === undefined) {
        continue;
      }
      const eligibleSchedules = employees
        .filter((employee) => canServeRequirement(employee, requirement, locationId))
        .map(({ id }) => schedules.get(id))
        .filter(isDefined);
      demands.push(openDemandOf(unit.occupied, eligibleSchedules).candidateIds);
    }
  }
  return demands;
}

/**
 * Whether the employees who can still be given a booking are enough for this one and every open one
 * beside it. A stored row that cannot be read fails the check: counted as absent, it would let two
 * bookings be promised the same person.
 */
export async function hasOpenPoolCapacity(
  write: WriteScope,
  stored: NewBooking,
): Promise<AppResult<boolean, InfrastructureAppError>> {
  const { booking } = stored;
  const incomingOpenUnits = booking.assignments.filter(
    (unit) => unit.resourceType === 'employee' && unit.resourceId === null,
  );
  const hasIncomingEmployeeAssignment = booking.assignments.some(
    (unit) => unit.resourceType === 'employee' && unit.resourceId !== null,
  );
  if (incomingOpenUnits.length === 0 && !hasIncomingEmployeeAssignment) {
    return ok(true);
  }

  const slack = SLOT_RULE_LIMITS.bufferMax * MS_PER_MINUTE;
  const searchSpan: TimeInterval = {
    start: asInstant(booking.occupied.start - slack),
    end: asInstant(booking.occupied.end + slack),
  };
  const openRead = await loadOverlappingOpenBookings(write, booking, searchSpan);
  if (openRead.isErr()) {
    return err(openRead.error);
  }
  const otherOpen = openRead.value;
  if (incomingOpenUnits.length === 0 && otherOpen.length === 0) {
    return ok(true);
  }

  const locationRecord = await locationsOf(write.scope, write.tx)
    .where({ id: booking.locationId })
    .select(...LOCATION_SELECT)
    .first();
  if (locationRecord === null) {
    return ok(false);
  }
  const locationRead = toLocation(locationRecord);
  if (locationRead.isErr()) {
    return err(locationRead.error);
  }
  const employeesRead = await loadActiveEmployees(write, booking.locationId);
  if (employeesRead.isErr()) {
    return err(employeesRead.error);
  }
  const location = locationRead.value;
  const employees = employeesRead.value;
  if (employees.length === 0) {
    return ok(false);
  }

  const window = {
    from: addLocalDays(localDateOf(searchSpan.start, location.zone), -1),
    to: addLocalDays(localDateOf(searchSpan.end, location.zone), 1),
  };
  const busyByEmployee = await loadBusyByEmployee({
    write,
    booking,
    employeeIds: employees.map((employee) => employee.id),
    queryRange: {
      start: startOfLocalDay(window.from, location.zone),
      end: startOfLocalDay(addLocalDays(window.to, 1), location.zone),
    },
  });

  const schedules = new Map<string, ResourceSchedule>(
    employees.map((employee) => [
      employee.id,
      {
        id: employee.id,
        availability: workingWindowsOf(employee, location, window),
        busy: intervalsAtDepth(busyByEmployee.get(employee.id) ?? [], 1),
      },
    ]),
  );

  const demands = collectOpenDemands({
    bookings: [...(incomingOpenUnits.length > 0 ? [stored] : []), ...otherOpen],
    incomingOccupied: booking.occupied,
    locationId: booking.locationId,
    employees,
    schedules,
  });
  return ok(demands.length === 0 || matchResources(demands) !== null);
}
