import type { ActorId } from '@modules/auth';

import { createPersistenceFailures } from '@lib/db';
import type { InfrastructureAppError } from '@lib/errors';
import { combine, err, fromThrowableAsync, ok, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { keyBy, literalGuard, unique } from '@lib/utils';

import {
  BOOKING_ERROR_CODES as CODES,
  bookingDataInvalid,
} from '../../domain/errors/booking-errors';
import { RESOURCE_TYPES, servesLocation } from '../../domain/models/bookable-resource';
import { compareIds, toBookableResourceId } from '../../domain/models/ids';

import { RESOURCE_SELECT, toResource } from './bookable-resource-record-mapper';
import { resourcesOf } from './tenant-ownership';

import type { BookableResource } from '../../domain/models/bookable-resource';
import type { BookableResourceId } from '../../domain/models/ids';
import type {
  BookableResourceRepository,
  ResourceListQuery,
  ResourceSummaryRecord,
} from '../../domain/ports/bookable-resource.repository';
import type { BookingScope } from '../../domain/ports/booking.repository';

const failures = createPersistenceFailures({
  module: 'booking.persistence',
  code: CODES.persistenceFailed,
  subject: 'Bookable resource',
});

const isResourceKind = literalGuard(RESOURCE_TYPES);

export class PrismaBookableResourceRepository implements BookableResourceRepository {
  findById(
    scope: BookingScope,
    id: BookableResourceId,
  ): AppResultAsync<BookableResource | null, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        resourcesOf(scope)
          .where({ id })
          .select(...RESOURCE_SELECT)
          .first(),
      failures.infraOnly('findById'),
    ).andThen((record) => (record === null ? okAsync(null) : toResource(record)));
  }

  findByIds(
    scope: BookingScope,
    ids: readonly BookableResourceId[],
  ): AppResultAsync<ReadonlyMap<BookableResourceId, BookableResource>, InfrastructureAppError> {
    const distinct = unique(ids);
    if (distinct.length === 0) {
      return okAsync(new Map());
    }
    return fromThrowableAsync(
      async () =>
        resourcesOf(scope)
          .where((resource) => resource.id.in(distinct))
          .select(...RESOURCE_SELECT)
          .limit(distinct.length)
          .all(),
      failures.infraOnly('findByIds'),
    ).andThen((records) =>
      combine(records.map(toResource)).map((resources) => keyBy(resources, (r) => r.id)),
    );
  }

  findEmployeeOf(
    scope: BookingScope,
    actorId: ActorId,
  ): AppResultAsync<BookableResource | null, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        resourcesOf(scope)
          .where({ assignedActorId: actorId, type: 'employee', isActive: true })
          .select(...RESOURCE_SELECT)
          .orderBy((resource) => resource.id.asc())
          .first(),
      failures.infraOnly('findEmployeeOf'),
    ).andThen((record) => (record === null ? okAsync(null) : toResource(record)));
  }

  list(
    scope: BookingScope,
    { servingLocationId, types, limit }: ResourceListQuery,
  ): AppResultAsync<readonly BookableResource[], InfrastructureAppError> {
    return fromThrowableAsync(async () => {
      let query = resourcesOf(scope).select(...RESOURCE_SELECT);
      if (types !== undefined) {
        query = query.where((resource) => resource.type.in([...types]));
      }
      const page = (matching: typeof query) =>
        matching
          .orderBy((resource) => resource.id.asc())
          .limit(limit)
          .all();

      if (servingLocationId === undefined) {
        return page(query);
      }
      const [own, shared, sent] = await Promise.all([
        page(query.where({ locationId: servingLocationId })),
        page(query.where((resource) => resource.locationId.isNull())),
        page(
          query
            .where((resource) => resource.locationId.neq(servingLocationId))
            .where((resource) => resource.coverage.isNotNull()),
        ),
      ]);
      const byId = new Map<string, (typeof own)[number]>();
      for (const record of [...own, ...shared, ...sent]) {
        byId.set(record.id, record);
      }
      return [...byId.values()];
    }, failures.infraOnly('list')).andThen((records) =>
      combine(records.map(toResource)).map((resources) => {
        const filtered =
          servingLocationId === undefined
            ? resources
            : resources.filter((resource) => servesLocation(resource, servingLocationId));
        return filtered.sort((a, b) => compareIds(a.id, b.id)).slice(0, limit);
      }),
    );
  }

  listSummaries(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<
    { readonly resources: readonly ResourceSummaryRecord[]; readonly isTruncated: boolean },
    InfrastructureAppError
  > {
    return fromThrowableAsync(
      async () =>
        resourcesOf(scope)
          .select('id', 'name', 'type', 'isActive')
          .orderBy([(resource) => resource.name.asc(), (resource) => resource.id.asc()])
          .limit(limit + 1)
          .all(),
      failures.infraOnly('listResourceSummaries'),
    ).andThen((rows) => {
      const resources: ResourceSummaryRecord[] = [];
      for (const row of rows.slice(0, limit)) {
        if (!isResourceKind(row.type)) {
          return err(bookingDataInvalid('resource'));
        }
        resources.push({
          id: toBookableResourceId(row.id),
          name: row.name,
          type: row.type,
          isActive: row.isActive,
        });
      }
      return ok({ resources, isTruncated: rows.length > limit });
    });
  }
}

export const prismaBookableResourceRepository = new PrismaBookableResourceRepository();
