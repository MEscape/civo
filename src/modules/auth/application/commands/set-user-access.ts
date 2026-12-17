import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { createRoleSet } from '../../domain/models/role-set';
import { loadAuthorizedManagedWebsite } from '../services/load-authorized-user-management';
import { resolveAccessChange, toMembershipWriteError } from '../services/resolve-access-target';

import type { PlatformAccessDependencies } from '../auth-dependencies';
import type { AccessTargetError } from '../services/resolve-access-target';

export type SetUserAccessError = AccessTargetError;

export interface SetUserAccessInput {
  readonly userId: string;
  readonly tenantId: string;
  /** The complete set the person holds in the website afterwards; at least one. */
  readonly roles: readonly string[];
  readonly expectedRoles?: readonly string[] | undefined;
}

/**
 * Gives a person access to a website, or replaces their complete set of roles there.
 * The last administrator of a website keeps the role; a platform administrator may change
 * their own access like anyone else's.
 */
export class SetUserAccess {
  constructor(private readonly deps: PlatformAccessDependencies) {}

  execute(input: SetUserAccessInput): AppResultAsync<undefined, SetUserAccessError> {
    return loadAuthorizedManagedWebsite(this.deps, input.tenantId).andThen((website) => {
      const roles = createRoleSet(input.roles);
      if (roles.isErr()) {
        return errAsync(roles.error);
      }
      return resolveAccessChange(this.deps, website, { ...input, requireVerified: true })
        .andThen(({ subject, options }) =>
          this.deps.members
            .replaceRolesKeepingAdministrator(subject, website.tenantId, {
              ...options,
              roles: roles.value,
            })
            .map((outcome) => ({ outcome, subject, options })),
        )
        .andThen(({ outcome, subject, options }): AppResultAsync<undefined, SetUserAccessError> => {
          if (outcome !== 'updated') {
            return errAsync(toMembershipWriteError(outcome));
          }
          this.deps.audit.record({
            type: 'membership.roles_changed',
            actorId: website.actor.id,
            tenantId: website.tenantId,
            subjectId: subject,
            roles: roles.value,
            previousRoles: options.expectedRoles,
          });
          return okAsync(undefined);
        });
    });
  }
}
