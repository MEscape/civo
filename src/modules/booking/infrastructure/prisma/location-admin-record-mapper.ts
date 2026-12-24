import { toJsonValue } from '@lib/db';
import type { InstantRecord } from '@lib/db';
import type { InfrastructureAppError } from '@lib/errors';
import { err } from '@lib/result';
import type { AppResult } from '@lib/result';

import { bookingDataInvalid } from '../../domain/errors/booking-errors';

import { writeAvailability } from './availability-record-mapper';
import { LOCATION_SELECT, toLocation } from './booking-location-record-mapper';
import { readInstant } from './instant-record-mapper';

import type { LocationRecord } from './booking-location-record-mapper';
import type { NewLocation, StoredLocation } from '../../domain/ports/location-admin.repository';

export interface LocationAdminRecord extends LocationRecord {
  readonly updatedAt: InstantRecord;
}

export const LOCATION_ADMIN_SELECT = [
  ...LOCATION_SELECT,
  'updatedAt',
] as const satisfies ReadonlyArray<keyof LocationAdminRecord>;

/** A stored location as the administration reads it; data that is not in the shape the rules expect is a failure. */
export function toStoredLocation(
  record: LocationAdminRecord,
): AppResult<StoredLocation, InfrastructureAppError> {
  const updatedAt = readInstant(record.updatedAt);
  return updatedAt === null
    ? err(bookingDataInvalid('location'))
    : toLocation(record).map((facts) => ({ ...facts, updatedAt }));
}

/** The columns a write sets, from what the rules hold; the hours become the stored JSON shape. */
export function toLocationColumns(location: NewLocation) {
  return {
    name: location.name,
    address: location.address,
    timeZone: location.zone,
    isActive: location.isActive,
    openingHours: toJsonValue(writeAvailability(location.openingHours)),
  };
}
