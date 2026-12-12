import type { ActorId, TenantId } from '@modules/auth';

import type { WebsiteId } from '../models/ids';
import type { BundeslandCode, JurisdictionCountry, LegalEntityKind } from '../models/jurisdiction';

export type LegalEvent =
  | {
      readonly type: 'legal.profile_updated';
      readonly actorId: ActorId;
      readonly websiteId: WebsiteId;
      readonly tenantId: TenantId;
      readonly country: JurisdictionCountry;
      readonly bundesland: BundeslandCode;
      readonly entityKind: LegalEntityKind;
    }
  | {
      readonly type: 'legal.profile_provisioned';
      readonly websiteId: WebsiteId;
      readonly tenantId: TenantId;
      readonly country: JurisdictionCountry;
      readonly bundesland: BundeslandCode;
      readonly entityKind: LegalEntityKind;
    };

export interface LegalAuditLog {
  record(event: LegalEvent): void;
}
