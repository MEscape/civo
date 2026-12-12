import type { TenantId } from '@modules/auth';

import type { InfrastructureAppError, UnexpectedAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { WebsiteId } from '../models/ids';

/** Initial jurisdiction selection supplied when creating a website. */
export interface InitialLegalJurisdiction {
  readonly country: string;
  readonly bundesland: string;
  readonly entityKind: string;
}

/** Failures the legal provisioning port may report. */
export type LegalProfileProvisioningError = InfrastructureAppError | UnexpectedAppError;

/** Input handed to the legal provisioning port when creating a website. */
export interface LegalProfileProvisioningInput {
  readonly tenantId: TenantId;
  readonly websiteId: WebsiteId;
  readonly organizationName: string;
  readonly legal: InitialLegalJurisdiction;
}

/**
 * Seeds the initial legal profile of a new website. The website module does
 * not know how legal profiles are validated or stored; the adapter hands the
 * jurisdiction selection to `@modules/legal` and translates its failures.
 */
export interface LegalProfileProvisioner {
  provision(
    input: LegalProfileProvisioningInput,
  ): AppResultAsync<void, LegalProfileProvisioningError>;
}
