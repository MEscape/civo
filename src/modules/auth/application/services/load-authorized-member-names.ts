import { okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isDefined } from '@lib/utils';

import { parseTenantHint } from '../../domain/models/tenant';

import {
  hasPlatformAuthority,
  loadAuthorizedWebsite,
  resolveTenantReach,
} from './load-authorized-user-management';

import type { ScopeError } from './load-authorized-user-management';
import type { Actor } from '../../domain/models/actor';
import type { TenantId } from '../../domain/models/ids';
import type { UserAdministrationDependencies } from '../auth-dependencies';
import type { ResolveMemberNamesScope } from '../contracts/user-views';

export interface AuthorizedMemberNamesScope {
  readonly actor: Actor;
  readonly tenantIds: readonly TenantId[] | null;
  readonly isTruncated: boolean;
}

function intersectReach(
  reachable: readonly TenantId[] | null,
  requested: readonly string[] | undefined,
): readonly TenantId[] | null {
  if (requested === undefined) {
    return reachable;
  }
  const parsedRequested = requested.map((id) => parseTenantHint(id)).filter(isDefined);
  if (reachable === null) {
    return parsedRequested;
  }
  const reachableSet = new Set(reachable);
  return parsedRequested.filter((id) => reachableSet.has(id));
}

/** Authorizes which website membership scope(s) the caller may resolve member names within. */
export function loadAuthorizedMemberNamesScope(
  deps: Pick<UserAdministrationDependencies, 'authorization' | 'members' | 'audit'>,
  scope?: ResolveMemberNamesScope,
): AppResultAsync<AuthorizedMemberNamesScope, ScopeError> {
  if (scope === undefined) {
    return deps.authorization.requireInTenant('website.read').map((actor) => ({
      actor,
      tenantIds: hasPlatformAuthority(actor) ? null : [actor.tenantId],
      isTruncated: false,
    }));
  }

  if (scope.kind === 'website') {
    return loadAuthorizedWebsite(deps, {
      permission: 'website.read',
      tenantId: scope.websiteId,
    }).map(({ actor, tenantId }) => ({ actor, tenantIds: [tenantId], isTruncated: false }));
  }

  return deps.authorization.requireActor().andThen((actor) => {
    if (hasPlatformAuthority(actor)) {
      return okAsync({ actor, tenantIds: null, isTruncated: false });
    }
    return resolveTenantReach(deps, actor, 'website.read').map((reach) => ({
      actor,
      tenantIds: intersectReach(
        reach.tenantIds,
        scope.kind === 'websites' ? scope.websiteIds : undefined,
      ),
      isTruncated: reach.isTruncated,
    }));
  });
}
