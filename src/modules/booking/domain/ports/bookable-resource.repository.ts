import type { ActorId } from '@modules/auth';

import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { BookingScope } from './booking.repository';
import type { BookableResource, ResourceKind } from '../models/bookable-resource';
import type { BookableResourceId, BookingLocationId } from '../models/ids';

export interface ResourceListQuery {
  readonly servingLocationId?: BookingLocationId;
  readonly types?: readonly ResourceKind[];
  readonly limit: number;
}

export interface ResourceSummaryRecord {
  readonly id: BookableResourceId;
  readonly name: string;
  readonly type: ResourceKind;
  readonly isActive: boolean;
}

export interface BookableResourceRepository {
  findById(
    scope: BookingScope,
    id: BookableResourceId,
  ): AppResultAsync<BookableResource | null, InfrastructureAppError>;

  findByIds(
    scope: BookingScope,
    ids: readonly BookableResourceId[],
  ): AppResultAsync<ReadonlyMap<BookableResourceId, BookableResource>, InfrastructureAppError>;

  findEmployeeOf(
    scope: BookingScope,
    actorId: ActorId,
  ): AppResultAsync<BookableResource | null, InfrastructureAppError>;

  list(
    scope: BookingScope,
    query: ResourceListQuery,
  ): AppResultAsync<readonly BookableResource[], InfrastructureAppError>;

  /** Lightweight listing without deserializing `availability`/`coverage`/`skills` JSON. */
  listSummaries(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<
    { readonly resources: readonly ResourceSummaryRecord[]; readonly isTruncated: boolean },
    InfrastructureAppError
  >;
}
