import type { AppResultAsync } from '@lib/result';

import { PLATFORM_TENANT_ID } from '../../domain/models/tenant';

import {
  loadAuthorizedManagedWebsite,
  loadAuthorizedPlatform,
  loadAuthorizedUserManagementScope,
  loadAuthorizedWebsite,
} from './load-authorized-user-management';

import type { AuthorizedScope, ScopeError, TenantReach } from './load-authorized-user-management';
import type { UserAdministrationDependencies } from '../auth-dependencies';
import type { InvitationListScope } from '../contracts/user-views';

type InvitationScopeDependencies = Pick<
  UserAdministrationDependencies,
  'authorization' | 'members' | 'audit'
>;

/** The scopes whose offers an actor may read; `tenantIds: null` is every scope, the platform's own included. */
type InvitationScope = TenantReach;

/**
 * Read offers only from explicitly authorized website scopes; platform offers require platform authority.
 * When a global listing filters to one website, that website is authorized directly so truncated
 * allowlists never deny a valid managed website.
 */
export function loadAuthorizedInvitationScope(
  deps: InvitationScopeDependencies,
  scope: InvitationListScope,
): AppResultAsync<InvitationScope, ScopeError> {
  if (scope.kind === 'website') {
    return loadAuthorizedWebsite(deps, { permission: 'user.read', tenantId: scope.tenantId }).map(
      ({ tenantId }) => ({ tenantIds: [tenantId], isTruncated: false }),
    );
  }
  if (scope.tenantId !== undefined) {
    return loadAuthorizedManagedWebsite(deps, scope.tenantId).map(({ tenantId }) => ({
      tenantIds: [tenantId],
      isTruncated: false,
    }));
  }
  return loadAuthorizedUserManagementScope(deps).map(({ tenantIds, isTruncated }) => ({
    tenantIds,
    isTruncated,
  }));
}

/** The named scope picks the authority: the platform's own offers need a platform administrator. */
export function loadAuthorizedInvitationRevocation(
  deps: InvitationScopeDependencies,
  tenantId: string,
): AppResultAsync<AuthorizedScope, ScopeError> {
  return tenantId === PLATFORM_TENANT_ID
    ? loadAuthorizedPlatform(deps)
    : loadAuthorizedManagedWebsite(deps, tenantId);
}
