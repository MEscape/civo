import { createPersistenceFailures } from '@lib/db';
import type { InfrastructureAppError } from '@lib/errors';
import { combine, fromThrowableAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { keyBy, unique } from '@lib/utils';

import { BOOKING_ERROR_CODES as CODES } from '../../domain/errors/booking-errors';

import { LOCATION_SELECT, toLocation } from './booking-location-record-mapper';
import { locationsOf } from './tenant-ownership';

import type { BookingLocationId } from '../../domain/models/ids';
import type {
  BookingLocationFacts,
  BookingLocationRepository,
} from '../../domain/ports/booking-location.repository';
import type { BookingScope } from '../../domain/ports/booking.repository';

const failures = createPersistenceFailures({
  module: 'booking.persistence',
  code: CODES.persistenceFailed,
  subject: 'Booking location',
});

export class PrismaBookingLocationRepository implements BookingLocationRepository {
  findById(
    scope: BookingScope,
    id: BookingLocationId,
  ): AppResultAsync<BookingLocationFacts | null, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        locationsOf(scope)
          .where({ id })
          .select(...LOCATION_SELECT)
          .first(),
      failures.infraOnly('findById'),
    ).andThen((record) => (record === null ? okAsync(null) : toLocation(record)));
  }

  findByIds(
    scope: BookingScope,
    ids: readonly BookingLocationId[],
  ): AppResultAsync<ReadonlyMap<BookingLocationId, BookingLocationFacts>, InfrastructureAppError> {
    const distinct = unique(ids);
    if (distinct.length === 0) {
      return okAsync(new Map());
    }
    return fromThrowableAsync(
      async () =>
        locationsOf(scope)
          .where((location) => location.id.in(distinct))
          .select(...LOCATION_SELECT)
          .limit(distinct.length)
          .all(),
      failures.infraOnly('findByIds'),
    ).andThen((records) =>
      combine(records.map(toLocation)).map((locations) => keyBy(locations, (l) => l.id)),
    );
  }
}

export const prismaBookingLocationRepository = new PrismaBookingLocationRepository();
