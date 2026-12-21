import type { InfrastructureAppError } from '@lib/errors';
import { okAsync, ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import {
  BOOTSTRAP_INVITER_ID,
  isInvitationOpen,
  isInvitationToken,
} from '../../domain/models/invitation';
import { PLATFORM_ADMIN_ROLE } from '../../domain/models/role';
import { findAccount } from '../services/find-account';
import { findSignedInActor } from '../services/find-signed-in-actor';
import { resolveInvitationAuthority } from '../services/invitation-authority';

import type { PreviewInvitationDependencies } from '../auth-dependencies';
import type { InvitationPreviewView } from '../contracts/user-views';

/**
 * What an emailed invitation offers, for the page that opens it: who it is
 * for, in which role, and until when, so a person sees what they are joining
 * before choosing a password. `null` for a link that is unknown, used,
 * expired, or whose inviter no longer holds authority (matching `AcceptInvitation`).
 * Only what the invited person already has, from the very email the link came in, leaves.
 *
 * @authorization public The single-use token in the emailed link is the credential; it is 256 random bits, so there is nothing to guess.
 * @rate-limit none Runs when a person opens the emailed link; a guess cannot succeed, and the account is only created by `AcceptInvitation`, which is limited.
 */
export class PreviewInvitation {
  constructor(private readonly deps: PreviewInvitationDependencies) {}

  execute(token: string): AppResultAsync<InvitationPreviewView | null, InfrastructureAppError> {
    const { invitations, tokens, clock, tenants, directory, currentActor } = this.deps;
    if (!isInvitationToken(token)) {
      return okAsync(null);
    }
    return invitations
      .findByTokenHash(tokens.hash(token))
      .andThen((found): AppResultAsync<InvitationPreviewView | null, InfrastructureAppError> => {
        if (found === null || !isInvitationOpen(found, clock.now())) {
          return okAsync(null);
        }
        const isPlatformInvitation = found.role === PLATFORM_ADMIN_ROLE;
        const websiteName = isPlatformInvitation ? okAsync(null) : tenants.findName(found.tenantId);
        // Bootstrap invitations come from configuration, never a directory account.
        const inviterLookup =
          found.invitedBy === BOOTSTRAP_INVITER_ID
            ? okAsync(null)
            : findAccount(directory, found.invitedBy);

        return ResultAsync.combine([
          websiteName,
          directory.findByEmail(found.email),
          inviterLookup,
          findSignedInActor(currentActor),
        ] as const).andThen(([organisation, account, inviter, actor]) =>
          resolveInvitationAuthority(this.deps, found, inviter).map((authority) => {
            if (!authority.isAllowed || (organisation === null && !isPlatformInvitation)) {
              return null;
            }
            return {
              email: found.email,
              role: found.role,
              organisation,
              expiresAt: found.expiresAt,
              requiresExistingAccount: account !== null,
              canAcceptExistingAccount:
                account !== null && account.emailVerified && actor?.id === account.id,
              invitedBy: inviter?.name ?? null,
            };
          }),
        );
      });
  }
}
