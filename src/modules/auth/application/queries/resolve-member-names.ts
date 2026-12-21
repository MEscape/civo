import type { InfrastructureAppError } from '@lib/errors';
import { okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { isValidOpaqueId, toActorId } from '../../domain/models/ids';
import { MAX_RESOLVED_NAMES } from '../auth-limits';
import { findAccountsByIds } from '../services/find-account';
import { listPlatformAdministratorIds } from '../services/list-platform-administrator-ids';
import { loadAuthorizedMemberNamesScope } from '../services/load-authorized-member-names';
import { hasPlatformAuthority } from '../services/load-authorized-user-management';

import type { Actor } from '../../domain/models/actor';
import type { ActorId, TenantId } from '../../domain/models/ids';
import type { UserAdministrationDependencies } from '../auth-dependencies';
import type {
  MemberNameListing,
  MemberNameView,
  ResolveMemberNamesScope,
} from '../contracts/user-views';
import type { ScopeError } from '../services/load-authorized-user-management';

export type { ResolveMemberNamesScope };

/**
 * Resolves display names (never email addresses) for member ids within the caller's authorized
 * scope. Platform administrators resolve any valid account id directly without loading memberships.
 * Non-platform readers resolve only requested ids that hold a membership in the authorized
 * website(s) or hold platform administrator authority.
 */
export class ResolveMemberNames {
  constructor(private readonly deps: UserAdministrationDependencies) {}

  execute(
    rawIds: readonly string[],
    scope?: ResolveMemberNamesScope,
  ): AppResultAsync<MemberNameListing, ScopeError> {
    return loadAuthorizedMemberNamesScope(this.deps, scope).andThen(
      ({ actor, tenantIds, isTruncated: isScopeTruncated }) => {
        const validUnique = new Set(rawIds.filter(isValidOpaqueId));
        const wantedIds = [...validUnique].slice(0, MAX_RESOLVED_NAMES).map(toActorId);
        const isOverCap = validUnique.size > wantedIds.length;
        return this.resolveForTenants({
          actor,
          tenantIds,
          wantedIds,
          isTruncated: isOverCap || isScopeTruncated,
        });
      },
    );
  }

  private resolveForTenants({
    actor,
    tenantIds,
    wantedIds,
    isTruncated,
  }: {
    readonly actor: Actor;
    readonly tenantIds: readonly TenantId[] | null;
    readonly wantedIds: readonly ActorId[];
    readonly isTruncated: boolean;
  }): AppResultAsync<MemberNameListing, InfrastructureAppError> {
    if (wantedIds.length === 0) {
      return okAsync({ names: [], isTruncated });
    }
    if (hasPlatformAuthority(actor)) {
      return this.lookupNames(wantedIds, isTruncated);
    }
    if (tenantIds !== null && tenantIds.length === 0) {
      return okAsync({ names: [], isTruncated });
    }

    return this.deps.members.findMembersAmong(wantedIds, tenantIds).andThen((memberIds) => {
      const memberSet = new Set<ActorId>(memberIds);
      if (memberSet.size === wantedIds.length) {
        return this.lookupNames(wantedIds, isTruncated);
      }
      return listPlatformAdministratorIds(this.deps).andThen((platformAdmins) => {
        const allowedIds = new Set<ActorId>([...memberIds, ...platformAdmins.ids]);
        const allowed = wantedIds.filter((id) => allowedIds.has(id));
        return this.lookupNames(allowed, isTruncated || platformAdmins.isTruncated);
      });
    });
  }

  private lookupNames(
    ids: readonly ActorId[],
    isTruncated: boolean,
  ): AppResultAsync<MemberNameListing, InfrastructureAppError> {
    if (ids.length === 0) {
      return okAsync({ names: [], isTruncated });
    }
    return findAccountsByIds(this.deps.directory, ids, MAX_RESOLVED_NAMES).map((found) => ({
      names: found.items.map((user): MemberNameView => ({ id: user.id, name: user.name })),
      isTruncated,
    }));
  }
}
