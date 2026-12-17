import { randomUUID } from 'node:crypto';

import { createPersistenceFailures, db } from '@lib/db';
import type { InfrastructureAppError } from '@lib/errors';
import { combine, err, errAsync, fromThrowableAsync, ok, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { keyBy, unique } from '@lib/utils';

import {
  BOOKING_ERROR_CODES as CODES,
  bookingDataInvalid,
  locationNotFound,
  locationStale,
} from '../../domain/errors/booking-errors';
import { toBookingLocationId } from '../../domain/models/ids';
import { asInstant, laterOf } from '../../domain/time/instant';
import { parseTimeZone } from '../../domain/time/time-zone';

import { toRecordInstant, versionWindow } from './instant-record-mapper';
import {
  LOCATION_ADMIN_SELECT,
  toLocationColumns,
  toStoredLocation,
} from './location-admin-record-mapper';
import { locationsOf } from './tenant-ownership';

import type { BookingLocationId } from '../../domain/models/ids';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type {
  LocationAdminRepository,
  LocationChange,
  LocationListQuery,
  LocationSummaryRecord,
  LocationWriteError,
  NewLocation,
  StoredLocation,
} from '../../domain/ports/location-admin.repository';
import type { Instant } from '../../domain/time/instant';

const failures = createPersistenceFailures({
  module: 'booking.persistence',
  code: CODES.persistenceFailed,
  subject: 'Booking location',
});

const LIKE_SPECIALS = /[\\%_]/g;

function matching(scope: BookingScope, { search, isActive }: LocationListQuery) {
  let records = locationsOf(scope);
  if (isActive !== undefined) {
    records = records.where({ isActive });
  }
  const text = search?.trim();
  if (text !== undefined && text !== '') {
    const pattern = `%${text.replace(LIKE_SPECIALS, '\\$&')}%`;
    records = records.where((location) => location.name.ilike(pattern));
  }
  return records;
}

export class PrismaLocationAdminRepository implements LocationAdminRepository {
  count(
    scope: BookingScope,
    query: LocationListQuery,
  ): AppResultAsync<number, InfrastructureAppError> {
    return fromThrowableAsync(async () => {
      const { total } = await matching(scope, query).aggregate((aggregate) => ({
        total: aggregate.count(),
      }));
      return total;
    }, failures.infraOnly('countLocations'));
  }

  list(
    scope: BookingScope,
    query: LocationListQuery,
  ): AppResultAsync<readonly StoredLocation[], InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        matching(scope, query)
          .select(...LOCATION_ADMIN_SELECT)
          .orderBy([(location) => location.name.asc(), (location) => location.id.asc()])
          .limit(query.limit)
          .offset(query.offset)
          .all(),
      failures.infraOnly('listLocations'),
    ).andThen((records) => combine(records.map(toStoredLocation)));
  }

  listNames(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<
    { readonly locations: readonly LocationSummaryRecord[]; readonly isTruncated: boolean },
    InfrastructureAppError
  > {
    return fromThrowableAsync(
      async () =>
        locationsOf(scope)
          .select('id', 'name', 'timeZone')
          .orderBy([(location) => location.name.asc(), (location) => location.id.asc()])
          .limit(limit + 1)
          .all(),
      failures.infraOnly('listLocationNames'),
    ).andThen((rows) => {
      const locations: LocationSummaryRecord[] = [];
      for (const row of rows.slice(0, limit)) {
        const zone = parseTimeZone(row.timeZone);
        if (zone === null) {
          return err(bookingDataInvalid('time zone'));
        }
        locations.push({ id: toBookingLocationId(row.id), name: row.name, zone });
      }
      return ok({ locations, isTruncated: rows.length > limit });
    });
  }

  findById(
    scope: BookingScope,
    id: BookingLocationId,
  ): AppResultAsync<StoredLocation | null, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        locationsOf(scope)
          .where({ id })
          .select(...LOCATION_ADMIN_SELECT)
          .first(),
      failures.infraOnly('findLocation'),
    ).andThen((record) => (record === null ? okAsync(null) : toStoredLocation(record)));
  }

  findByIds(
    scope: BookingScope,
    ids: readonly BookingLocationId[],
  ): AppResultAsync<ReadonlyMap<BookingLocationId, StoredLocation>, InfrastructureAppError> {
    const distinct = unique(ids);
    if (distinct.length === 0) {
      return okAsync(new Map());
    }
    return fromThrowableAsync(
      async () =>
        locationsOf(scope)
          .where((location) => location.id.in(distinct))
          .select(...LOCATION_ADMIN_SELECT)
          .limit(distinct.length)
          .all(),
      failures.infraOnly('findLocationsByIds'),
    ).andThen((records) =>
      combine(records.map(toStoredLocation)).map((locations) => keyBy(locations, (l) => l.id)),
    );
  }

  create(
    scope: BookingScope,
    location: NewLocation,
    now: Instant,
  ): AppResultAsync<StoredLocation, InfrastructureAppError> {
    const id = randomUUID();
    const stamp = toRecordInstant(now);
    return fromThrowableAsync(async () => {
      await db.orm.public.BookingLocation.select('id').create({
        id,
        tenantId: scope.tenantId,
        websiteId: scope.websiteId,
        ...toLocationColumns(location),
        createdAt: stamp,
        updatedAt: stamp,
      });
      return { ...location, id: toBookingLocationId(id), updatedAt: now };
    }, failures.infraOnly('createLocation'));
  }

  save(
    scope: BookingScope,
    { stored, expected, now }: LocationChange,
  ): AppResultAsync<StoredLocation, LocationWriteError> {
    const stamp = laterOf(now, asInstant(expected + 1));
    return fromThrowableAsync(
      async () =>
        locationsOf(scope)
          .where({ id: stored.id })
          .where((location) => location.updatedAt.gte(versionWindow(expected).from))
          .where((location) => location.updatedAt.lt(versionWindow(expected).until))
          .updateAndCount({ ...toLocationColumns(stored), updatedAt: toRecordInstant(stamp) }),
      failures.infraOnly('saveLocation'),
    ).andThen((swapped): AppResultAsync<StoredLocation, LocationWriteError> => {
      if (swapped > 0) {
        return okAsync({ ...stored, updatedAt: stamp });
      }
      return this.findById(scope, stored.id).andThen((current) =>
        errAsync(current === null ? locationNotFound() : locationStale()),
      );
    });
  }
}

export const prismaLocationAdminRepository = new PrismaLocationAdminRepository();
