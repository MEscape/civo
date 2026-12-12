import type { AuthorizationService } from '@modules/auth';

import type { Clock } from '@lib/clock';
import type { NotFoundAppError } from '@lib/errors';
import type { RateLimiter } from '@lib/rate-limit';

import type { ComponentCatalog } from '../domain/ports/component-catalog.port';
import type { DataSourcePort } from '../domain/ports/data-source.port';
import type { LegalSnapshotSource } from '../domain/ports/legal-snapshot-source.port';
import type { MapSource } from '../domain/ports/map-source.port';
import type { MigrationRepository } from '../domain/ports/migration.repository';
import type { PageSource } from '../domain/ports/page-source.port';
import type { ReleaseAccess, ReleaseAccessError } from '../domain/ports/release-access.port';
import type { ReleaseAuditLog } from '../domain/ports/release-audit-log.port';
import type { ReleaseRepository } from '../domain/ports/release.repository';
import type { WebsiteSource } from '../domain/ports/website-source.port';

/**
 * What every protected release use case is built from. The commands that change the live website
 * or remove its data spend a budget per person; the queries ignore it.
 */
export interface ReleaseDependencies {
  readonly access: ReleaseAccess;
  readonly authorization: AuthorizationService;
  readonly rateLimiter: RateLimiter;
  readonly websites: WebsiteSource;
  readonly releases: ReleaseRepository;
  readonly audit: ReleaseAuditLog;
}

export type ReleaseOperationError = ReleaseAccessError | NotFoundAppError;

/** Restoring a release checks any stored legal snapshot against `@modules/legal` before activating it. */
export interface RollbackReleaseDependencies extends ReleaseDependencies {
  readonly legal: Pick<LegalSnapshotSource, 'isValidStored'>;
}

/** Publishing also reads the pages, maps, legal disclosures and component registry, and stamps a time. */
export interface PublishReleaseDependencies extends ReleaseDependencies {
  readonly pages: PageSource;
  readonly maps: MapSource;
  readonly legal: LegalSnapshotSource;
  readonly components: ComponentCatalog;
  readonly clock: Clock;
}

/** Looking at an earlier release also asks how well today's components can draw it. */
export interface ReleasePreviewDependencies extends ReleaseDependencies {
  readonly components: ComponentCatalog;
}

/** The public site has no actor, so it gets no authorization service. */
export interface PublicReleaseDependencies {
  readonly releases: ReleaseRepository;
}

/** What every migration use case adds: where plans are kept. */
export interface MigrationDependencies extends ReleaseDependencies {
  readonly migrations: MigrationRepository;
}

/** Proposing reads the live release's trees and the component registry. */
export interface ProposeMigrationDependencies extends MigrationDependencies {
  readonly pages: PageSource;
  readonly components: ComponentCatalog;
}

/** Applying re-reads the live release, writes drafts through the builder and stamps a time. */
export interface ApplyMigrationDependencies extends MigrationDependencies {
  readonly pages: PageSource;
  readonly clock: Clock;
}

/** Deleting data asks the pages, the maps and the live release whether they still show it. */
export interface DeleteUnusedDataDependencies extends ReleaseDependencies {
  readonly data: DataSourcePort;
  readonly maps: MapSource;
}

/** Deleting a map asks the draft pages and the live release whether they still place it. */
export interface DeleteUnusedMapDependencies extends ReleaseDependencies {
  readonly maps: MapSource;
  readonly pages: PageSource;
}
