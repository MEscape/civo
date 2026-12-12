import type { TenantId } from '@modules/auth';

import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { WebsiteId } from '../models/ids';
import type { SnapshotLegalConfig } from '../models/release-snapshot';
import type { PublishablePage } from '../publishing/publishable';

export type LegalSnapshotSourceError = ValidationAppError | InfrastructureAppError;

export interface BuiltLegalSnapshot {
  readonly snapshot: SnapshotLegalConfig;
  readonly isPublishReady: boolean;
  readonly blockingCount: number;
}

/**
 * Produces the frozen legal snapshot (`SnapshotLegalConfig`) for a website at publish time
 * along with whether statutory disclosures are complete enough to publish.
 * Owned and interpreted by `@modules/legal`.
 */
export interface LegalSnapshotSource {
  buildForWebsite(input: {
    readonly websiteId: WebsiteId;
    readonly tenantId: TenantId;
    readonly websiteName: string;
    readonly pages?: readonly PublishablePage[] | undefined;
  }): AppResultAsync<BuiltLegalSnapshot, LegalSnapshotSourceError>;
  isValidStored(raw: unknown): boolean;
}
