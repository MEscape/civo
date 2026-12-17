import type { ConflictAppError, InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import {
  cannotRevokeSelf,
  permissionDenied,
  platformRoleConfigured,
  userNotFound,
} from '../../domain/errors/auth-errors';
import { isConfiguredPlatformAdmin } from '../../domain/models/actor';
import { parseActorId } from '../../domain/models/ids';
import { findAccount } from '../services/find-account';

import type { Actor } from '../../domain/models/actor';
import type { DirectoryUser } from '../../domain/ports/user-directory.port';
import type { UserAdministrationDependencies } from '../auth-dependencies';
import type { AuthorizationError } from '../authorization-service';

export type RevokePlatformAdminError =
  AuthorizationError | InfrastructureAppError | NotFoundAppError | ConflictAppError;

/**
 * Takes the stored platform administrator role away. Nobody revokes themselves,
 * bootstrap-configured administrators cannot be removed in the database, and the
 * audit event is driven directly by the locked deletion outcome (no TOCTOU race).
 */
export class RevokePlatformAdmin {
  constructor(private readonly deps: UserAdministrationDependencies) {}

  execute(rawUserId: string): AppResultAsync<undefined, RevokePlatformAdminError> {
    return this.deps.authorization
      .requireInTenant('platform.admin.manage')
      .andThen((actor) =>
        this.loadRevocableAccount(actor, rawUserId).andThen((account) =>
          this.revoke(actor, account),
        ),
      );
  }

  private loadRevocableAccount(
    actor: Actor,
    rawUserId: string,
  ): AppResultAsync<DirectoryUser, RevokePlatformAdminError> {
    const subject = parseActorId(rawUserId);
    if (subject.isErr()) {
      return errAsync(userNotFound());
    }
    if (subject.value === actor.id) {
      return errAsync(cannotRevokeSelf());
    }
    return findAccount(this.deps.directory, subject.value).andThen((account) => {
      if (account === null) {
        return errAsync(userNotFound());
      }
      if (isConfiguredPlatformAdmin(this.deps.bootstrapAdminEmails, account)) {
        return errAsync(platformRoleConfigured());
      }
      return okAsync(account);
    });
  }

  private revoke(
    actor: Actor,
    account: DirectoryUser,
  ): AppResultAsync<undefined, RevokePlatformAdminError> {
    return this.deps.members
      .revokePlatformAdmin(account.id, {
        actorId: actor.id,
        authority: actor.platformAuthority ?? 'membership',
        subjectEmail: account.email,
      })
      .andThen((outcome): AppResultAsync<undefined, RevokePlatformAdminError> => {
        switch (outcome) {
          case 'unauthorized':
            return errAsync(permissionDenied());
          case 'not_admin':
            return okAsync(undefined);
          case 'revoked':
            this.deps.audit.record({
              type: 'platform_admin.revoked',
              actorId: actor.id,
              subjectId: account.id,
            });
            return okAsync(undefined);
        }
      });
  }
}
