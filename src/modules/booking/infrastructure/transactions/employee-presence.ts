import type { InfrastructureAppError } from '@lib/errors';
import { combine, err, ok } from '@lib/result';
import type { AppResult } from '@lib/result';

import { workingWindowsOf } from '../../domain/scheduling/resource-windows';
import { addLocalDays } from '../../domain/time/local-date';
import { listCovers, mergeIntervals } from '../../domain/time/time-interval';
import { localDateOf } from '../../domain/time/time-zone';
import { RESOURCE_SELECT, toResource } from '../prisma/bookable-resource-record-mapper';
import { LOCATION_SELECT, toLocation } from '../prisma/booking-location-record-mapper';
import { recordMillis } from '../prisma/instant-record-mapper';
import { assignmentsOf, locationsOf, resourcesOf } from '../prisma/tenant-ownership';

import type { Assignment, Booking } from '../../domain/models/booking';
import type { WriteScope } from '../prisma/tenant-ownership';

/** The employees the booking takes with this write; one it already held for the same time is kept. */
async function newlyNamedEmployees(
  { tx, scope }: WriteScope,
  booking: Booking,
): Promise<Assignment[]> {
  const named = booking.assignments.filter(
    (unit) => unit.resourceType === 'employee' && unit.resourceId !== null,
  );
  if (named.length === 0) {
    return [];
  }
  const kept = await assignmentsOf(scope, tx)
    .where({ bookingId: booking.id, isActive: true })
    .select('resourceId', 'occupiedStart', 'occupiedEnd')
    .all();
  return named.filter(
    ({ resourceId, occupied }) =>
      !kept.some(
        (row) =>
          row.resourceId === resourceId &&
          recordMillis(row.occupiedStart) === occupied.start &&
          recordMillis(row.occupiedEnd) === occupied.end,
      ),
  );
}

/**
 * Whether every employee the booking newly names is still there and working then. Read under the
 * resource locks, which a change of their calendar takes too: whoever left, or was marked absent,
 * after the free times were read is not booked. One that does not exist is left to the foreign key.
 */
export async function areEmployeesWorking(
  write: WriteScope,
  booking: Booking,
): Promise<AppResult<boolean, InfrastructureAppError>> {
  const units = await newlyNamedEmployees(write, booking);
  if (units.length === 0) {
    return ok(true);
  }
  const [locationRecord, records] = await Promise.all([
    locationsOf(write.scope, write.tx)
      .where({ id: booking.locationId })
      .select(...LOCATION_SELECT)
      .first(),
    resourcesOf(write.scope, write.tx)
      .where((row) => row.id.in(units.map((unit) => String(unit.resourceId))))
      .select(...RESOURCE_SELECT)
      .all(),
  ]);
  if (locationRecord === null) {
    return ok(true);
  }
  const location = toLocation(locationRecord);
  if (location.isErr()) {
    return err(location.error);
  }
  return combine(records.map(toResource)).map((employees) =>
    employees.every(
      (employee) =>
        employee.isActive &&
        units
          .filter((unit) => unit.resourceId === employee.id)
          .every(({ occupied }) => {
            const windows = workingWindowsOf(employee, location.value, {
              from: addLocalDays(localDateOf(occupied.start, location.value.zone), -1),
              to: addLocalDays(localDateOf(occupied.end, location.value.zone), 1),
            });
            return listCovers(mergeIntervals(windows), occupied);
          }),
    ),
  );
}
