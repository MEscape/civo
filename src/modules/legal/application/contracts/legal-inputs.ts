import type { TenantId } from '@modules/auth';

import type {
  BundeslandCode,
  JurisdictionCountry,
  LegalDocumentKind,
  LegalEntityKind,
} from './legal-constraints';
import type { PageLegalCapabilities } from '../../domain/models/legal-evaluation';
import type { CustomProcessor, LegalProfileFields } from '../../domain/models/legal-profile';

export type { CustomProcessor };

export interface SaveLegalProfileInput extends LegalProfileFields {
  readonly websiteId: string;
}

export interface ProvisionInitialLegalProfileInput {
  readonly tenantId: TenantId;
  readonly websiteId: string;
  readonly organizationName: string;
  readonly country: JurisdictionCountry;
  readonly bundesland: BundeslandCode;
  readonly entityKind: LegalEntityKind;
}

export interface BuildLegalReleaseSnapshotInput {
  readonly websiteId: string;
  readonly tenantId: TenantId;
  readonly websiteName: string;
  readonly pages?: readonly PageLegalCapabilities[] | undefined;
}

export interface GetPlatformLegalDocumentInput {
  readonly kind: LegalDocumentKind;
}
