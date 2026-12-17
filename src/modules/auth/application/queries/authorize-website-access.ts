import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { PLATFORM_TENANT_ID } from '../../domain/models/tenant';
import {
  hasPlatformAuthority,
  loadAuthorizedWebsite,
  recordPermissionDenial,
} from '../services/load-authorized-user-management';

import type { Permission } from '../../domain/models/permission';
import type { WebsiteAccessDependencies } from '../auth-dependencies';
import type { AuthorizedScope, ScopeError } from '../services/load-authorized-user-management';

export type AuthorizeWebsiteAccessError = ScopeError;

/**
 * Authorizes the signed-in actor for `permission` in the named website and returns the target-scoped
 * `Actor` (carrying roles resolved for `tenantId`, never another website's roles) plus `tenantId`.
 * Fails with the single `forbidden` error for a stranger and a missing website alike, auditing denials.
 */
export class AuthorizeWebsiteAccess {
  constructor(private readonly deps: WebsiteAccessDependencies) {}

  execute(
    permission: Permission,
    rawTenantId: string,
  ): AppResultAsync<AuthorizedScope, AuthorizeWebsiteAccessError> {
    return loadAuthorizedWebsite(this.deps, { permission, tenantId: rawTenantId }).andThen(
      (scope): AppResultAsync<AuthorizedScope, AuthorizeWebsiteAccessError> => {
        if (!hasPlatformAuthority(scope.actor)) {
          return okAsync(scope);
        }
        // A member's website exists by their membership; platform authority also reaches ids that name no website.
        return this.deps.tenants.exists(scope.tenantId).andThen((exists) =>
          exists
            ? okAsync(scope)
            : errAsync(
                recordPermissionDenial({
                  audit: this.deps.audit,
                  // Log under PLATFORM_TENANT_ID so a non-existent website id never writes a phantom AuditEntry row.
                  actor: { ...scope.actor, tenantId: PLATFORM_TENANT_ID },
                  permission,
                }),
              ),
        );
      },
    );
  }
}
