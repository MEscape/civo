import type { ConflictAppError, InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { BookingChange, BookingScope } from './booking.repository';
import type { BookableResourceId, BookableServiceId, BookingLocationId } from '../models/ids';
import type { ServiceLocationSetting } from '../models/service-location';
import type { NewService, StoredService } from '../models/stored-service';
import type { Instant } from '../time/instant';

export interface ServiceListEntry {
  readonly id: BookableServiceId;
  readonly name: string;
  readonly category: string | null;
  readonly durationMinutes: number;
  readonly isActive: boolean;
  readonly homeLocationId: BookingLocationId | null;
  readonly copiedFromLocationId: BookingLocationId | null;
  readonly setting: Pick<ServiceLocationSetting, 'isActive' | 'isOnlineBookable'>;
}

export interface ServiceListing {
  readonly entries: readonly ServiceListEntry[];
  readonly isTruncated: boolean;
}

export interface AdoptableService {
  readonly id: BookableServiceId;
  readonly name: string;
  readonly category: string | null;
  readonly durationMinutes: number;
  readonly offeredAt: readonly BookingLocationId[];
  readonly homeLocationId: BookingLocationId | null;
}

export interface ServiceChange {
  readonly service: { readonly stored: StoredService; readonly expected: Instant } | null;
  readonly setting: {
    readonly serviceId: BookableServiceId;
    readonly stored: ServiceLocationSetting;
    readonly expected: Instant;
  } | null;
  readonly cancellations: readonly BookingChange[];
  readonly now: Instant;
}

export interface AdoptableServiceListing {
  readonly services: readonly AdoptableService[];
  readonly isTruncated: boolean;
}

export interface ServiceNameSummary {
  readonly id: BookableServiceId;
  readonly name: string;
  readonly category: string | null;
  readonly isActive: boolean;
}

export interface ServiceNameListing {
  readonly services: readonly ServiceNameSummary[];
  readonly isTruncated: boolean;
}

export interface ServiceCategoryListing {
  readonly categories: readonly string[];
  readonly isTruncated: boolean;
}

export interface ResourceUseCounts {
  readonly counts: ReadonlyMap<BookableResourceId, number>;
  readonly isTruncated: boolean;
}

export interface CreateServiceRecord {
  readonly service: NewService;
  readonly locationId: BookingLocationId;
  readonly setting: Omit<ServiceLocationSetting, 'locationId'>;
}

export interface EnableServiceRequest {
  readonly serviceId: BookableServiceId;
  readonly setting: ServiceLocationSetting;
  readonly now: Instant;
}

export type ServiceWriteError = ConflictAppError | NotFoundAppError | InfrastructureAppError;

export interface ServiceAdminRepository {
  // @truncation none the returned ServiceListing carries `isTruncated`
  listAtLocation(
    scope: BookingScope,
    locationId: BookingLocationId,
    limit: number,
  ): AppResultAsync<ServiceListing, InfrastructureAppError>;

  listAdoptable(
    scope: BookingScope,
    locationId: BookingLocationId | null,
    limit: number,
  ): AppResultAsync<AdoptableServiceListing, InfrastructureAppError>;

  findById(
    scope: BookingScope,
    id: BookableServiceId,
  ): AppResultAsync<StoredService | null, InfrastructureAppError>;

  findByIds(
    scope: BookingScope,
    ids: readonly BookableServiceId[],
  ): AppResultAsync<ReadonlyMap<BookableServiceId, StoredService>, InfrastructureAppError>;

  /** Active services switched on at one or more locations of the website, each once. */
  listOfferedServices(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<readonly ServiceNameSummary[], InfrastructureAppError>;

  listNames(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<ServiceNameListing, InfrastructureAppError>;

  listCategories(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<ServiceCategoryListing, InfrastructureAppError>;

  countResourceUse(
    scope: BookingScope,
    limit: number,
  ): AppResultAsync<ResourceUseCounts, InfrastructureAppError>;

  create(
    scope: BookingScope,
    created: CreateServiceRecord,
    now: Instant,
  ): AppResultAsync<StoredService, InfrastructureAppError>;

  enable(
    scope: BookingScope,
    request: EnableServiceRequest,
  ): AppResultAsync<StoredService, ServiceWriteError>;

  save(
    scope: BookingScope,
    change: ServiceChange,
  ): AppResultAsync<StoredService, ServiceWriteError>;
}
