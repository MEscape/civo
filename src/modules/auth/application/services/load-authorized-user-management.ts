import type { ForbiddenAppError, InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { permissionDenied, tenantInvalid } from '../../domain/errors/auth-errors';
import { actorHasPermission } from '../../domain/models/authorize';
import { rolesWithPermission } from '../../domain/models/role';
import { PLATFORM_TENANT_ID, parseTenantHint } from '../../domain/models/tenant';
import { MAX_WEBSITE_OPTIONS } from '../auth-limits';

import type { Actor } from '../../domain/models/actor';
import type { DenialReason } from '../../domain/models/authorize';
import type { TenantId } from '../../domain/models/ids';
import type { Permission } from '../../domain/models/permission';
import type { Role } from '../../domain/models/role';
import type { SecurityAuditLog } from '../../domain/ports/security-audit-log.port';
import type { TenantRepository } from '../../domain/ports/tenant.repository';
import type { UserAdministrationDependencies } from '../auth-dependencies';
import type { AuthorizationError } from '../authorization-service';
import type { WebsiteOptions } from '../contracts/user-views';

type Dependencies = Pick<UserAdministrationDependencies, 'authorization' | 'members' | 'audit'>;

/** What every loader and scope query of user administration can fail with. */
export type ScopeError = AuthorizationError | InfrastructureAppError | ValidationAppError;

/** The websites an actor reaches. `tenantIds` is `null` for platform authority: every website. */
export interface TenantReach {
  readonly tenantIds: readonly TenantId[] | null;
  /** True when the actor reaches more websites than one read lists; `tenantIds` is then its first part. */
  readonly isTruncated: boolean;
}

/** A manager always receives an explicit website allowlist; only platform authority gets `null`. */
export interface UserManagementScope extends TenantReach {
  readonly actor: Actor;
}

/** An actor and the one scope they are authorized in: a website, or the platform's own. */
export interface AuthorizedScope {
  readonly actor: Actor;
  readonly tenantId: TenantId;
}

/**
 * Records a website-scoped authorization denial in the security audit log and returns the single
 * client-safe `permissionDenied` error. Logs against `actor.tenantId` so a forged or non-existent
 * target website id never enters the durable audit trail, while distinguishing cross-tenant probes.
 */
export function recordPermissionDenial({
  audit,
  actor,
  permission,
  reason = 'permission_missing',
}: {
  readonly audit: SecurityAuditLog;
  readonly actor: Actor;
  readonly permission: Permission;
  readonly reason?: DenialReason;
}): ForbiddenAppError {
  audit.record({
    type: 'authorization.denied',
    actorId: actor.id,
    tenantId: actor.tenantId,
    permission,
    reason,
  });
  return permissionDenied();
}

/** The one place that answers "is this actor the platform's administrator" for scoping decisions. */
export function hasPlatformAuthority(actor: Actor): boolean {
  return actorHasPermission(actor, 'platform.admin.manage');
}

/** Authority over the platform's own scope, for what no website owns (its offers and their revocation). */
export function loadAuthorizedPlatform(
  deps: Pick<Dependencies, 'authorization'>,
): AppResultAsync<AuthorizedScope, AuthorizationError> {
  return deps.authorization
    .requireInTenant('platform.admin.manage')
    .map((actor) => ({ actor, tenantId: PLATFORM_TENANT_ID }));
}

function findAuthorizedTenantIds(
  deps: Pick<Dependencies, 'members' | 'audit'>,
  actor: Actor,
  permission: Permission,
): AppResultAsync<TenantReach, ScopeError> {
  return deps.members
    .findTenantIdsWithRoles(actor.id, rolesWithPermission(permission), MAX_WEBSITE_OPTIONS)
    .andThen(({ tenantIds, isTruncated }): AppResultAsync<TenantReach, ScopeError> =>
      tenantIds.length === 0
        ? errAsync(recordPermissionDenial({ audit: deps.audit, actor, permission }))
        : okAsync({ tenantIds, isTruncated }),
    );
}

export function resolveTenantReach(
  deps: Pick<Dependencies, 'members' | 'audit'>,
  actor: Actor,
  permission: Permission,
): AppResultAsync<TenantReach, ScopeError> {
  if (hasPlatformAuthority(actor) && actorHasPermission(actor, permission)) {
    return okAsync({ tenantIds: null, isTruncated: false });
  }
  return findAuthorizedTenantIds(deps, actor, permission);
}

export function nameReachedWebsites(
  tenants: TenantRepository,
  { tenantIds, isTruncated }: TenantReach,
): AppResultAsync<WebsiteOptions, InfrastructureAppError> {
  return tenants.listNames(tenantIds, MAX_WEBSITE_OPTIONS).map((names) => ({
    websites: names.websites,
    isTruncated: isTruncated || names.isTruncated,
  }));
}

function authorizeActorInWebsite(
  deps: Pick<Dependencies, 'members' | 'audit'>,
  input: {
    readonly actor: Actor;
    readonly tenantId: TenantId;
    readonly permission: Permission;
  },
): AppResultAsync<AuthorizedScope, ScopeError> {
  const { actor, tenantId, permission } = input;
  return rolesInWebsite(deps, actor, tenantId).andThen((roles) => {
    const actorInWebsite = { ...actor, tenantId, roles };
    if (actorHasPermission(actorInWebsite, permission)) {
      return okAsync({ actor: actorInWebsite, tenantId });
    }
    const reason: DenialReason =
      tenantId !== actor.tenantId && roles.length === 0 ? 'tenant_mismatch' : 'permission_missing';
    return errAsync(
      recordPermissionDenial({
        audit: deps.audit,
        actor,
        permission,
        reason,
      }),
    );
  });
}

/**
 * Authorizes an explicit website selection within a resolved user-management scope.
 * When the manager's allowlist was truncated, verifies membership directly on the named website
 * so valid websites beyond `MAX_WEBSITE_OPTIONS` remain reachable instead of returning 403.
 */
export function selectAuthorizedWebsiteInScope(
  deps: Pick<Dependencies, 'members' | 'audit'>,
  input: {
    readonly scope: UserManagementScope;
    readonly tenantId: string;
    readonly permission: Permission;
  },
): AppResultAsync<TenantId, ScopeError> {
  const { scope, permission } = input;
  const selected = parseTenantHint(input.tenantId);
  if (selected === null) {
    return errAsync(tenantInvalid());
  }
  if (scope.tenantIds === null || scope.tenantIds.includes(selected)) {
    return okAsync(selected);
  }
  if (scope.isTruncated) {
    return authorizeActorInWebsite(deps, {
      actor: scope.actor,
      tenantId: selected,
      permission,
    }).map(({ tenantId }) => tenantId);
  }
  return errAsync(
    recordPermissionDenial({
      audit: deps.audit,
      actor: scope.actor,
      permission,
      reason: selected !== scope.actor.tenantId ? 'tenant_mismatch' : 'permission_missing',
    }),
  );
}

export function loadAuthorizedUserManagementScope(
  deps: Dependencies,
): AppResultAsync<UserManagementScope, ScopeError> {
  return deps.authorization
    .requireActor()
    .andThen((actor): AppResultAsync<UserManagementScope, ScopeError> =>
      resolveTenantReach(deps, actor, 'user.manage').map((reach) => ({ actor, ...reach })),
    );
}

function rolesInWebsite(
  deps: Pick<Dependencies, 'members'>,
  actor: Actor,
  tenantId: TenantId,
): AppResultAsync<readonly Role[], InfrastructureAppError> {
  return hasPlatformAuthority(actor)
    ? okAsync(actor.roles)
    : deps.members.findRoles(actor.id, tenantId);
}

/** Authorizes the actor in the website a request names; the ambient tenant never stands in for a missing one. */
export function loadAuthorizedWebsite(
  deps: Dependencies,
  options: { readonly permission: Permission; readonly tenantId: string },
): AppResultAsync<AuthorizedScope, ScopeError> {
  return deps.authorization
    .requireActor()
    .andThen((actor): AppResultAsync<AuthorizedScope, ScopeError> => {
      const tenantId = parseTenantHint(options.tenantId);
      if (tenantId === null) {
        return errAsync(tenantInvalid());
      }
      return authorizeActorInWebsite(deps, {
        actor,
        tenantId,
        permission: options.permission,
      });
    });
}

export function loadAuthorizedManagedWebsite(
  deps: Dependencies,
  rawTenantId: string,
): AppResultAsync<AuthorizedScope, ScopeError> {
  return loadAuthorizedWebsite(deps, { permission: 'user.manage', tenantId: rawTenantId });
}
