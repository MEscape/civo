import type { InfrastructureAppError } from '@lib/errors';
import { combine, ok } from '@lib/result';
import type { AppResult } from '@lib/result';
import { isString, keyBy, unique } from '@lib/utils';

import { toBookableResourceId, toBookableServiceId } from '../../domain/models/ids';
import { STORED_SERVICE_SELECT, toStoredService } from '../prisma/service-admin-record-mapper';
import {
  readStoredSettings,
  STORED_SERVICE_LOCATION_SELECT,
} from '../prisma/service-location-record-mapper';
import { serviceLocationsOf, servicesOf } from '../prisma/tenant-ownership';

import { loadResourceTypes } from './service-settings-loader';

import type { BookableResourceId, BookableServiceId } from '../../domain/models/ids';
import type { StoredService } from '../../domain/models/stored-service';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { ServiceNameSummary } from '../../domain/ports/service-admin.repository';
import type { Transaction } from '../prisma/tenant-ownership';

export async function readService(scope: BookingScope, id: BookableServiceId, tx?: Transaction) {
  const record = await servicesOf(scope, tx)
    .where({ id })
    .select(...STORED_SERVICE_SELECT)
    .include('locations', (rows) => rows.select(...STORED_SERVICE_LOCATION_SELECT))
    .first();
  if (record === null) {
    return null;
  }
  const types = await loadResourceTypes(scope, record.locations, tx);
  return readStoredSettings(record.locations, types).andThen((settings) =>
    toStoredService(record, settings),
  );
}

export async function readServicesByIds(
  scope: BookingScope,
  ids: readonly BookableServiceId[],
): Promise<AppResult<ReadonlyMap<BookableServiceId, StoredService>, InfrastructureAppError>> {
  const distinct = unique(ids);
  if (distinct.length === 0) {
    return ok(new Map());
  }
  const records = await servicesOf(scope)
    .where((service) => service.id.in(distinct))
    .select(...STORED_SERVICE_SELECT)
    .include('locations', (rows) => rows.select(...STORED_SERVICE_LOCATION_SELECT))
    .limit(distinct.length)
    .all();
  const types = await loadResourceTypes(
    scope,
    records.flatMap((record) => record.locations),
  );
  return combine(
    records.map((record) =>
      readStoredSettings(record.locations, types).andThen((settings) =>
        toStoredService(record, settings),
      ),
    ),
  ).map((services) => keyBy(services, (service) => service.id));
}

export async function readOfferedServices(
  scope: BookingScope,
  limit: number,
): Promise<readonly ServiceNameSummary[]> {
  const rows = await servicesOf(scope)
    .where({ isActive: true })
    .where((service) => service.locations.some({ isActive: true }))
    .select('id', 'name', 'category', 'isActive')
    .orderBy([(service) => service.name.asc(), (service) => service.id.asc()])
    .limit(limit)
    .all();
  return rows.map(({ id, name, category, isActive }) => ({
    id: toBookableServiceId(id),
    name,
    category: category === '' ? null : category,
    isActive,
  }));
}

export async function readServiceNames(scope: BookingScope, limit: number) {
  const rows = await servicesOf(scope)
    .select('id', 'name', 'category', 'isActive')
    .orderBy([(service) => service.name.asc(), (service) => service.id.asc()])
    .limit(limit + 1)
    .all();
  return {
    services: rows.slice(0, limit).map(({ id, name, category, isActive }) => ({
      id: toBookableServiceId(id),
      name,
      category: category === '' ? null : category,
      isActive,
    })),
    isTruncated: rows.length > limit,
  };
}

export async function readCategories(scope: BookingScope, limit: number) {
  const rows = await servicesOf(scope)
    .where((service) => service.category.isNotNull())
    .select('category')
    .orderBy([(service) => service.category.asc(), (service) => service.id.asc()])
    .limit(limit + 1)
    .all();
  const names = new Set(
    rows
      .slice(0, limit)
      .flatMap((row) => (row.category === null || row.category === '' ? [] : [row.category])),
  );
  return {
    categories: [...names].sort((a, b) => a.localeCompare(b)),
    isTruncated: rows.length > limit,
  };
}

function resourceIdOf(link: unknown): string | null {
  if (typeof link !== 'object' || link === null || !('resourceId' in link)) {
    return null;
  }
  const { resourceId } = link;
  return isString(resourceId) ? resourceId : null;
}

export async function readResourceUse(scope: BookingScope, limit: number) {
  const rows = await serviceLocationsOf(scope)
    .select('serviceId', 'resources')
    .orderBy([(row) => row.serviceId.asc(), (row) => row.locationId.asc()])
    .limit(limit + 1)
    .all();
  const services = new Map<BookableResourceId, Set<string>>();
  for (const row of rows.slice(0, limit)) {
    const links: readonly unknown[] = Array.isArray(row.resources) ? row.resources : [];
    for (const link of links) {
      const rawId = resourceIdOf(link);
      if (rawId !== null) {
        const resourceId = toBookableResourceId(rawId);
        services.set(resourceId, (services.get(resourceId) ?? new Set()).add(row.serviceId));
      }
    }
  }
  return {
    counts: new Map([...services].map(([resourceId, users]) => [resourceId, users.size])),
    isTruncated: rows.length > limit,
  };
}
