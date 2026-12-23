import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { createRoleSet } from '../../domain/models/role-set';
import { loadAuthorizedManagedWebsite } from '../services/load-authorized-user-management';
import { resolveAccessChange, toMembershipWriteError } from '../services/resolve-access-target';

import type { TenantRole } from '../../domain/models/role';
import type { PlatformAccessDependencies } from '../auth-dependencies';
import type { AuthorizedScope } from '../services/load-authorized-user-management';
import type { AccessTargetError } from '../services/resolve-access-target';

interface SetUserAccessInput {
  readonly userId: string;
  readonly tenantId: string;
  /** The complete set the person holds in the website afterwards; at least one. */
  readonly roles: readonly string[];
  /** The roles the actor saw; an empty list means no access. Required, so no write is a blind overwrite. */
  readonly expectedRoles: readonly string[];
}

/**
 * Gives a person access to a website, or replaces their complete set of roles there.
 * The last administrator of a website keeps the role; a platform administrator may change
 * their own access like anyone else's.
 */
export class SetUserAccess {
  constructor(private readonly deps: PlatformAccessDependencies) {}

  execute(input: SetUserAccessInput): AppResultAsync<undefined, AccessTargetError> {
    return loadAuthorizedManagedWebsite(this.deps, input.tenantId).andThen((website) =>
      createRoleSet(input.roles).asyncAndThen((roles) => this.applyChange(website, input, roles)),
    );
  }

  private applyChange(
    website: AuthorizedScope,
    input: SetUserAccessInput,
    roles: readonly TenantRole[],
  ): AppResultAsync<undefined, AccessTargetError> {
    return resolveAccessChange(this.deps, website, { ...input, requireVerified: true }).andThen(
      ({ subject, options }) =>
        this.deps.members
          .replaceRolesKeepingAdministrator(subject, website.tenantId, { ...options, roles })
          .andThen((outcome): AppResultAsync<undefined, AccessTargetError> => {
            if (outcome !== 'updated') {
              return errAsync(toMembershipWriteError(outcome));
            }
            this.deps.audit.record({
              type: 'membership.roles_changed',
              actorId: website.actor.id,
              tenantId: website.tenantId,
              subjectId: subject,
              roles,
              previousRoles: options.expectedRoles,
            });
            return okAsync(undefined);
          }),
    );
  }
}
