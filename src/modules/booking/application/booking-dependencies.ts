import type { Clock } from '@lib/clock';
import type { ClientAddressProvider, RateLimiter } from '@lib/rate-limit';

import type { ActorMessageRepository } from '../domain/ports/actor-message.repository';
import type { BookableResourceRepository } from '../domain/ports/bookable-resource.repository';
import type { BookableServiceRepository } from '../domain/ports/bookable-service.repository';
import type { BookingAccess } from '../domain/ports/booking-access.port';
import type { BookingAuditLog } from '../domain/ports/booking-audit-log.port';
import type { BookingCatalogRepository } from '../domain/ports/booking-catalog.repository';
import type { BookingIdentityGenerator } from '../domain/ports/booking-identity.port';
import type { BookingLocationRepository } from '../domain/ports/booking-location.repository';
import type { BookingNotifier } from '../domain/ports/booking-notifier.port';
import type { BookingRetentionRepository } from '../domain/ports/booking-retention.repository';
import type { BookingWorkspaceDirectory } from '../domain/ports/booking-workspaces.port';
import type { BookingRepository } from '../domain/ports/booking.repository';
import type { EmployeePreferenceRepository } from '../domain/ports/employee-preference.repository';
import type { LocationAdminRepository } from '../domain/ports/location-admin.repository';
import type { ResourceAdminRepository } from '../domain/ports/resource-admin.repository';
import type { ServiceAdminRepository } from '../domain/ports/service-admin.repository';
import type { TeamDirectory } from '../domain/ports/team-directory.port';
import type { TeamRepository } from '../domain/ports/team.repository';
import type { WebsiteDirectoryRepository } from '../domain/ports/website-directory.repository';

interface BookingStores {
  readonly bookings: BookingRepository;
  readonly services: BookableServiceRepository;
  readonly resources: BookableResourceRepository;
  readonly locations: BookingLocationRepository;
  readonly audit: BookingAuditLog;
  readonly clock: Clock;
  readonly rateLimiter: RateLimiter;
  readonly notifier: BookingNotifier;
  readonly identity: BookingIdentityGenerator;
}

export interface BookingDependencies extends BookingStores {
  readonly access: BookingAccess;
  readonly preferences: EmployeePreferenceRepository;
}

export interface BookingFlowDependencies extends BookingStores {
  readonly websites: WebsiteDirectoryRepository;
  readonly clientAddress: ClientAddressProvider;
}

export interface CatalogDependencies extends BookingFlowDependencies {
  readonly catalog: BookingCatalogRepository;
}

export interface EmployeeAreaDependencies extends BookingDependencies {
  readonly messages: ActorMessageRepository;
  readonly locationAdmin: Pick<LocationAdminRepository, 'list' | 'listNames'>;
  readonly serviceAdmin: Pick<
    ServiceAdminRepository,
    'findById' | 'findByIds' | 'listOfferedServices' | 'listNames'
  >;
}

export interface LocationAdminDependencies extends Pick<
  BookingDependencies,
  'access' | 'clock' | 'rateLimiter'
> {
  readonly audit: BookingAuditLog;
  readonly locations: LocationAdminRepository;
  readonly bookings: Pick<BookingRepository, 'list' | 'count' | 'listBlocking'>;
}

export interface ServiceAdminDependencies extends Pick<
  BookingDependencies,
  'access' | 'clock' | 'rateLimiter' | 'notifier'
> {
  readonly audit: BookingAuditLog;
  readonly services: ServiceAdminRepository;
  readonly locations: Pick<LocationAdminRepository, 'findById' | 'findByIds' | 'listNames'>;
  readonly resources: Pick<BookableResourceRepository, 'findByIds' | 'list' | 'listSummaries'>;
  readonly bookings: Pick<BookingRepository, 'list' | 'count'>;
}

export interface ResourceAdminDependencies extends Pick<
  BookingDependencies,
  'access' | 'clock' | 'rateLimiter'
> {
  readonly audit: BookingAuditLog;
  readonly resources: ResourceAdminRepository;
  readonly locations: Pick<LocationAdminRepository, 'findById'>;
  readonly bookings: Pick<BookingRepository, 'list' | 'listBlocking'>;
}

export interface TeamDependencies extends Pick<
  BookingDependencies,
  'access' | 'clock' | 'rateLimiter'
> {
  readonly audit: BookingAuditLog;
  readonly team: TeamRepository;
  readonly directory: TeamDirectory;
  readonly locations: Pick<LocationAdminRepository, 'findById' | 'findByIds' | 'listNames'>;
  readonly bookings: Pick<BookingRepository, 'list'>;
}

export interface BookingRetentionDependencies {
  readonly retention: BookingRetentionRepository;
  readonly clock: Clock;
  readonly retentionDays: number;
}

export interface WorkspaceDependencies {
  readonly workspaces: BookingWorkspaceDirectory;
}
