import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { loadAuthorizedManagedWebsite } from '../services/load-authorized-user-management';
import { resolveAccessChange, toMembershipWriteError } from '../services/resolve-access-target';

import type { PlatformAccessDependencies } from '../auth-dependencies';
import type { AuthorizedScope } from '../services/load-authorized-user-management';
import type { AccessTargetError } from '../services/resolve-access-target';

interface RemoveUserAccessInput {
  readonly userId: string;
  readonly tenantId: string;
  /** The roles the actor saw; an empty list means no access. Required, so no write is a blind overwrite. */
  readonly expectedRoles: readonly string[];
}

/** Takes a person's access to a website away; the website's last administrator cannot be removed. */
export class RemoveUserAccess {
  constructor(private readonly deps: PlatformAccessDependencies) {}

  execute(input: RemoveUserAccessInput): AppResultAsync<undefined, AccessTargetError> {
    return loadAuthorizedManagedWebsite(this.deps, input.tenantId).andThen((website) =>
      this.applyRemoval(website, input),
    );
  }

  private applyRemoval(
    website: AuthorizedScope,
    input: RemoveUserAccessInput,
  ): AppResultAsync<undefined, AccessTargetError> {
    return resolveAccessChange(this.deps, website, { ...input, requireVerified: false }).andThen(
      ({ subject, options }) =>
        this.deps.members
          .removeMemberKeepingAdministrator(subject, website.tenantId, options)
          .andThen((outcome): AppResultAsync<undefined, AccessTargetError> => {
            if (outcome !== 'updated') {
              return errAsync(toMembershipWriteError(outcome));
            }
            this.deps.audit.record({
              type: 'membership.removed',
              actorId: website.actor.id,
              tenantId: website.tenantId,
              subjectId: subject,
              removedRoles: options.expectedRoles,
            });
            return okAsync(undefined);
          }),
    );
  }
}
