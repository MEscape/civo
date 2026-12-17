import { createPersistenceFailures } from '@lib/db';
import type { InfrastructureAppError } from '@lib/errors';
import { errAsync, fromThrowableAsync, okAsync } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';

import {
  BOOKING_ERROR_CODES as CODES,
  serviceAlreadyOffered,
} from '../../domain/errors/booking-errors';
import { readAdoptable, readListing } from '../transactions/service-listing-queries';
import {
  readCategories,
  readOfferedServices,
  readResourceUse,
  readService,
  readServiceNames,
  readServicesByIds,
} from '../transactions/service-lookup-queries';
import {
  writeEnablement,
  writeNewService,
  writeServiceChange,
} from '../transactions/service-write-transactions';

import type { BookableServiceId, BookingLocationId } from '../../domain/models/ids';
import type { StoredService } from '../../domain/models/stored-service';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type {
  AdoptableServiceListing,
  CreateServiceRecord,
  EnableServiceRequest,
  ResourceUseCounts,
  ServiceAdminRepository,
  ServiceCategoryListing,
  ServiceChange,
  ServiceListing,
  ServiceNameListing,
  ServiceNameSummary,
  ServiceWriteError,
} from '../../domain/ports/service-admin.repository';
import type { Instant } from '../../domain/time/instant';

const failures = createPersistenceFailures({
  module: 'booking.persistence',
  code: CODES.persistenceFailed,
  subject: 'Bookable service',
});

function found(
  read: AppResult<StoredService, InfrastructureAppError> | null,
): AppResultAsync<StoredService | null, InfrastructureAppError> {
  if (read === null) {
    return okAsync(null);
  }
  return read.isOk() ? okAsync(read.value) : errAsync(read.error);
}

export class PrismaServiceAdminRepository implements ServiceAdminRepository {
  listAtLocation(
    scope: BookingScope,
    locationId: BookingLocationId,
    limit: number,
  ): AppResultAsync<ServiceListing, InfrastructureAppError> {
    return fromThrowableAsync(
      () => readListing(scope, locationId, limit),
      failures.infraOnly('listServices'),
    );
  }

  listAdoptable(
    scope: BookingScope,
    locationId: BookingLocationId | null,
    limit: number,
  ): AppResultAsync<AdoptableServiceListing, InfrastructureAppError> {
    return fromThrowableAsync(
      () => readAdoptable(scope, locationId, limit),
      failures.infraOnly('listAdoptableServices'),
    );
  }

  findById(
    scope: BookingScope,
    id: BookableServiceId,
  ): AppResultAsync<StoredService | null, InfrastructureAppError> {
    return fromThrowableAsync(
      () => readService(scope, id),
      failures.infraOnly('findService'),
    ).andThen(found);
  }

  findByIds(
    scope: BookingScope,
    ids: readonly BookableServiceId[],
  ): AppResultAsync<ReadonlyMap<BookableServiceId, StoredService>, InfrastructureAppError> {
    return fromThrowableAsync(
      () => readServicesByIds(scope, ids),
      failures.infraOnly('findServicesByIds'),
    ).andThen((result) => (result.isOk() ? okAsync(result.value) : errAsync(result.error)));
  }

  listOfferedServices(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<readonly ServiceNameSummary[], InfrastructureAppError> {
    return fromThrowableAsync(
      () => readOfferedServices(scope, limit),
      failures.infraOnly('listOfferedServices'),
    );
  }

  listNames(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<ServiceNameListing, InfrastructureAppError> {
    return fromThrowableAsync(
      () => readServiceNames(scope, limit),
      failures.infraOnly('listServiceNames'),
    );
  }

  listCategories(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<ServiceCategoryListing, InfrastructureAppError> {
    return fromThrowableAsync(
      () => readCategories(scope, limit),
      failures.infraOnly('listCategories'),
    );
  }

  countResourceUse(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<ResourceUseCounts, InfrastructureAppError> {
    return fromThrowableAsync(
      () => readResourceUse(scope, limit),
      failures.infraOnly('countResourceUse'),
    );
  }

  create(
    scope: BookingScope,
    created: CreateServiceRecord,
    now: Instant,
  ): AppResultAsync<StoredService, InfrastructureAppError> {
    return fromThrowableAsync(
      () => writeNewService(scope, created, now),
      failures.infraOnly('createService'),
    );
  }

  enable(
    scope: BookingScope,
    request: EnableServiceRequest,
  ): AppResultAsync<StoredService, ServiceWriteError> {
    return fromThrowableAsync(
      () => writeEnablement({ scope, ...request }),
      failures.orConflict('enableService', () => serviceAlreadyOffered()),
    ).andThen((outcome) =>
      outcome.kind === 'done' ? okAsync(outcome.value) : errAsync(outcome.refusal),
    );
  }

  save(
    scope: BookingScope,
    change: ServiceChange,
  ): AppResultAsync<StoredService, ServiceWriteError> {
    return fromThrowableAsync(
      () => writeServiceChange(scope, change),
      failures.infraOnly('saveService'),
    ).andThen((outcome) =>
      outcome.kind === 'done' ? okAsync(outcome.value) : errAsync(outcome.refusal),
    );
  }
}

export const prismaServiceAdminRepository = new PrismaServiceAdminRepository();
