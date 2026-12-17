import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { PLATFORM_TENANT_ID } from '../../domain/models/tenant';
import {
  hasPlatformAuthority,
  loadAuthorizedWebsite,
  recordPermissionDenial,
} from '../services/load-authorized-user-management';

import type { TenantId } from '../../domain/models/ids';
import type { Permission } from '../../domain/models/permission';
import type { WebsiteAccessDependencies } from '../auth-dependencies';
import type { ScopeError } from '../services/load-authorized-user-management';

export type AuthorizeWebsiteAccessError = ScopeError;

/**
 * Whether the signed-in actor holds `permission` in the named website, decided from the actor's own
 * memberships in that website (a platform administrator reaches every website that exists).
 * Fails with the one `forbidden` error for a stranger and a missing website alike, auditing denials.
 */
export class AuthorizeWebsiteAccess {
  constructor(private readonly deps: WebsiteAccessDependencies) {}

  execute(
    permission: Permission,
    rawTenantId: string,
  ): AppResultAsync<TenantId, AuthorizeWebsiteAccessError> {
    return loadAuthorizedWebsite(this.deps, { permission, tenantId: rawTenantId }).andThen(
      ({ actor, tenantId }): AppResultAsync<TenantId, AuthorizeWebsiteAccessError> => {
        if (!hasPlatformAuthority(actor)) {
          return okAsync(tenantId);
        }
        // A member's website exists by their membership; platform authority also reaches ids that name no website.
        return this.deps.tenants.exists(tenantId).andThen((exists) =>
          exists
            ? okAsync(tenantId)
            : errAsync(
                recordPermissionDenial({
                  audit: this.deps.audit,
                  // Log under PLATFORM_TENANT_ID so a non-existent website id never writes a phantom AuditEntry row.
                  actor: { ...actor, tenantId: PLATFORM_TENANT_ID },
                  permission,
                }),
              ),
        );
      },
    );
  }
}
