import type { InfrastructureAppError } from '@lib/errors';
import { ResultAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isDefined, unique } from '@lib/utils';

import { actorHasPermission } from '../../domain/models/authorize';
import { rolesWithPermission } from '../../domain/models/role';
import { hasPlatformAuthority } from '../services/load-authorized-user-management';

import type { Permission } from '../../domain/models/permission';
import type { ReachablePermissionsDependencies } from '../auth-dependencies';
import type { AuthorizationError } from '../authorization-service';

type ListReachablePermissionsError = AuthorizationError | InfrastructureAppError;

/**
 * Reports which of the requested permissions the signed-in actor holds in at least one website
 * (or via platform authority). Unlike access enforcement queries, missing capabilities are omitted
 * from the returned set rather than recorded as authorization denials, and website names are never
 * queried.
 *
 * @authorization system Navigation capability discovery; every target screen still authorizes independently.
 */
export class ListReachablePermissions {
  constructor(private readonly deps: ReachablePermissionsDependencies) {}

  execute(
    permissions: readonly Permission[],
  ): AppResultAsync<ReadonlySet<Permission>, ListReachablePermissionsError> {
    const requested = unique(permissions);
    return this.deps.authorization.requireActor().andThen((actor) => {
      if (requested.length === 0) {
        return okAsync<ReadonlySet<Permission>>(new Set());
      }
      if (hasPlatformAuthority(actor)) {
        return okAsync<ReadonlySet<Permission>>(
          new Set(requested.filter((permission) => actorHasPermission(actor, permission))),
        );
      }
      return ResultAsync.combine(
        requested.map((permission) =>
          this.deps.members
            .findTenantIdsWithRoles(actor.id, rolesWithPermission(permission), 1)
            .map(({ tenantIds }) => (tenantIds.length > 0 ? permission : null)),
        ),
      ).map((held): ReadonlySet<Permission> => new Set(held.filter(isDefined)));
    });
  }
}
