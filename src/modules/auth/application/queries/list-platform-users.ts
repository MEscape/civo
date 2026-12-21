import type { InfrastructureAppError } from '@lib/errors';
import { loadClampedPage, toPage } from '@lib/pagination';
import { ResultAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { unique } from '@lib/utils';

import { MAX_PLATFORM_FILTERED_PEOPLE } from '../auth-limits';
import { listPlatformAdministratorIds } from '../services/list-platform-administrator-ids';
import {
  loadAuthorizedUserManagementScope,
  selectAuthorizedWebsiteInScope,
} from '../services/load-authorized-user-management';
import { toAccountView } from '../user-view-mappers';

import type { ActorId, TenantId } from '../../domain/models/ids';
import type { PlatformUserListDependencies } from '../auth-dependencies';
import type { ListPlatformUsersOptions, PlatformUserListing } from '../contracts/user-views';
import type { ScopeError, UserManagementScope } from '../services/load-authorized-user-management';

/** The administrators of the platform who also match the website or role filter (all of them when there is none). */
function administratorsAmong(
  narrowed: readonly ActorId[] | null,
  admins: readonly ActorId[],
): readonly ActorId[] {
  if (narrowed === null) {
    return admins;
  }
  const matching = new Set(narrowed);
  return admins.filter((id) => matching.has(id));
}

/**
 * Everyone with an account across managed websites, filtered by text, website,
 * role, or platform administrator status, sorted and paginated with memberships attached.
 */
export class ListPlatformUsers {
  constructor(private readonly deps: PlatformUserListDependencies) {}

  execute(options: ListPlatformUsersOptions): AppResultAsync<PlatformUserListing, ScopeError> {
    return loadAuthorizedUserManagementScope(this.deps).andThen((scope) => {
      if (options.tenantId === null) {
        return this.list(options, scope, null);
      }
      return selectAuthorizedWebsiteInScope(this.deps, {
        scope,
        tenantId: options.tenantId,
        permission: 'user.manage',
      }).andThen((selected) => this.list(options, scope, selected));
    });
  }

  private list(
    options: ListPlatformUsersOptions,
    scope: UserManagementScope,
    selectedTenantId: TenantId | null,
  ): AppResultAsync<PlatformUserListing, ScopeError> {
    const { members, directory } = this.deps;
    const { actor, tenantIds, isTruncated: isScopeTruncated } = scope;
    // Include an explicitly authorized website even when the manager's allowlist was truncated.
    const manageableTenantIds =
      tenantIds !== null && selectedTenantId !== null
        ? unique([...tenantIds, selectedTenantId])
        : tenantIds;

    return ResultAsync.combine([
      listPlatformAdministratorIds(this.deps),
      this.narrow(options, manageableTenantIds, selectedTenantId),
    ] as const).andThen(([platformAdmins, narrowed]) => {
      const isTruncated = narrowed.isTruncated || isScopeTruncated || platformAdmins.isTruncated;
      const ids = options.onlyPlatformAdmins
        ? administratorsAmong(narrowed.ids, platformAdmins.ids)
        : narrowed.ids;

      if (ids !== null && ids.length === 0) {
        return okAsync<PlatformUserListing>({
          canManagePlatform: manageableTenantIds === null,
          manageableTenantIds,
          users: toPage([], 0, { ...options.page, page: 1 }),
          isTruncated,
          selfId: actor.id,
        });
      }

      return loadClampedPage(options.page, (page) =>
        directory.search({ ids, text: options.text, sort: options.sort, page }),
      ).andThen((found) =>
        members
          .listMembershipsOf(
            found.items.map((user) => user.id),
            manageableTenantIds ?? undefined,
          )
          .map((memberships): PlatformUserListing => {
            const adminIds = new Set(platformAdmins.ids);
            const allowedTenants =
              manageableTenantIds === null ? null : new Set(manageableTenantIds);
            return {
              canManagePlatform: manageableTenantIds === null,
              manageableTenantIds,
              users: {
                ...found,
                items: found.items.map((user) => ({
                  ...toAccountView(user, adminIds.has(user.id)),
                  // Enforce scope again: a manager sees only the websites they manage.
                  memberships: (memberships.get(user.id) ?? [])
                    .filter(
                      ({ tenantId }) => allowedTenants === null || allowedTenants.has(tenantId),
                    )
                    .map(({ tenantId, roles }) => ({ tenantId, roles })),
                })),
              },
              isTruncated,
              selfId: actor.id,
            };
          }),
      );
    });
  }

  /** The people a website or role filter leaves, or `null` when neither is set: everyone. */
  private narrow(
    options: ListPlatformUsersOptions,
    tenantIds: readonly TenantId[] | null,
    selectedTenantId: TenantId | null,
  ): AppResultAsync<
    { readonly ids: readonly ActorId[] | null; readonly isTruncated: boolean },
    InfrastructureAppError
  > {
    if (tenantIds === null && selectedTenantId === null && options.role === null) {
      return okAsync({ ids: null, isTruncated: false });
    }
    return this.deps.members.findMemberIds(
      {
        tenantId: selectedTenantId,
        role: options.role,
        ...(selectedTenantId === null && tenantIds !== null ? { tenantIds } : {}),
      },
      MAX_PLATFORM_FILTERED_PEOPLE,
    );
  }
}
