import { createPersistenceFailures } from '@lib/db';
import type { InfrastructureAppError } from '@lib/errors';
import { combine, fromThrowableAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { keyBy, unique } from '@lib/utils';

import { BOOKING_ERROR_CODES as CODES } from '../../domain/errors/booking-errors';
import { loadResourceTypes } from '../transactions/service-settings-loader';

import { SERVICE_SELECT, toService } from './bookable-service-record-mapper';
import { SERVICE_LOCATION_SELECT, readSettings } from './service-location-record-mapper';
import { servicesOf } from './tenant-ownership';

import type { BookableService } from '../../domain/models/bookable-service';
import type { BookableServiceId } from '../../domain/models/ids';
import type { BookableServiceRepository } from '../../domain/ports/bookable-service.repository';
import type { BookingScope } from '../../domain/ports/booking.repository';

const failures = createPersistenceFailures({
  module: 'booking.persistence',
  code: CODES.persistenceFailed,
  subject: 'Bookable service',
});

export class PrismaBookableServiceRepository implements BookableServiceRepository {
  findById(
    scope: BookingScope,
    id: BookableServiceId,
  ): AppResultAsync<BookableService | null, InfrastructureAppError> {
    return fromThrowableAsync(async () => {
      const record = await servicesOf(scope)
        .where({ id })
        .select(...SERVICE_SELECT)
        .include('locations', (rows) => rows.select(...SERVICE_LOCATION_SELECT))
        .first();
      if (record === null) {
        return null;
      }
      return { record, types: await loadResourceTypes(scope, record.locations) };
    }, failures.infraOnly('findById')).andThen((found) =>
      found === null
        ? okAsync(null)
        : readSettings(found.record.locations, found.types).andThen((settings) =>
            toService(found.record, settings),
          ),
    );
  }

  findByIds(
    scope: BookingScope,
    ids: readonly BookableServiceId[],
  ): AppResultAsync<ReadonlyMap<BookableServiceId, BookableService>, InfrastructureAppError> {
    const distinct = unique(ids);
    if (distinct.length === 0) {
      return okAsync(new Map());
    }
    return fromThrowableAsync(async () => {
      const records = await servicesOf(scope)
        .where((service) => service.id.in(distinct))
        .select(...SERVICE_SELECT)
        .include('locations', (rows) => rows.select(...SERVICE_LOCATION_SELECT))
        .limit(distinct.length)
        .all();
      const types = await loadResourceTypes(
        scope,
        records.flatMap((record) => record.locations),
      );
      return { records, types };
    }, failures.infraOnly('findByIds')).andThen(({ records, types }) =>
      combine(
        records.map((record) =>
          readSettings(record.locations, types).andThen((settings) => toService(record, settings)),
        ),
      ).map((services) => keyBy(services, (service) => service.id)),
    );
  }
}

export const prismaBookableServiceRepository = new PrismaBookableServiceRepository();
