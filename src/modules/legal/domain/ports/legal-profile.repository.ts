import type { TenantId } from '@modules/auth';

import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { WebsiteId } from '../models/ids';
import type { LegalProfile, LegalProfileDraft } from '../models/legal-profile';

export interface LegalProfileRepository {
  findByWebsiteId(
    websiteId: WebsiteId,
    tenantId: TenantId,
  ): AppResultAsync<LegalProfile | null, InfrastructureAppError>;
  upsert(
    websiteId: WebsiteId,
    tenantId: TenantId,
    draft: LegalProfileDraft,
  ): AppResultAsync<LegalProfile, InfrastructureAppError>;
}
