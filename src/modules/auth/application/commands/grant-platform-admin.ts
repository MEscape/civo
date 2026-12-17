import type { ConflictAppError, InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { permissionDenied, userNotFound } from '../../domain/errors/auth-errors';
import { parseActorId } from '../../domain/models/ids';
import { findAccount } from '../services/find-account';

import type { Actor } from '../../domain/models/actor';
import type { DirectoryUser } from '../../domain/ports/user-directory.port';
import type { UserAdministrationDependencies } from '../auth-dependencies';
import type { AuthorizationError } from '../authorization-service';

export type GrantPlatformAdminError =
  AuthorizationError | InfrastructureAppError | NotFoundAppError | ConflictAppError;

/**
 * Makes an existing verified account a platform administrator. Only a platform
 * administrator may grant it; an unknown or unverified account answers "not found".
 * Idempotent: granting to someone who already holds the role emits no duplicate audit event.
 */
export class GrantPlatformAdmin {
  constructor(private readonly deps: UserAdministrationDependencies) {}

  execute(rawUserId: string): AppResultAsync<undefined, GrantPlatformAdminError> {
    return this.deps.authorization
      .requireInTenant('platform.admin.manage')
      .andThen((actor) =>
        this.loadVerifiedAccount(rawUserId).andThen((account) => this.grant(actor, account)),
      );
  }

  private loadVerifiedAccount(
    rawUserId: string,
  ): AppResultAsync<DirectoryUser, GrantPlatformAdminError> {
    const subject = parseActorId(rawUserId);
    if (subject.isErr()) {
      return errAsync(userNotFound());
    }
    return findAccount(this.deps.directory, subject.value).andThen((account) =>
      account?.emailVerified ? okAsync(account) : errAsync(userNotFound()),
    );
  }

  private grant(
    actor: Actor,
    account: DirectoryUser,
  ): AppResultAsync<undefined, GrantPlatformAdminError> {
    return this.deps.members
      .grantPlatformAdmin(account.id, { actor, subjectEmail: account.email })
      .andThen((outcome): AppResultAsync<undefined, GrantPlatformAdminError> => {
        switch (outcome) {
          case 'unauthorized':
            return errAsync(permissionDenied());
          case 'already_admin':
            return okAsync(undefined);
          case 'granted':
            this.deps.audit.record({
              type: 'platform_admin.granted',
              actorId: actor.id,
              subjectId: account.id,
            });
            return okAsync(undefined);
        }
      });
  }
}
