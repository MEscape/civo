import type { InfrastructureAppError } from '@lib/errors';
import { okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { isConfiguredPlatformAdmin } from '../../domain/models/actor';
import { normalizeEmail } from '../../domain/models/credentials';
import { BOOTSTRAP_INVITER_ID } from '../../domain/models/invitation';
import { PLATFORM_ADMIN_ROLE, permissionsForRole } from '../../domain/models/role';

import { findAccount } from './find-account';

import type { Invitation } from '../../domain/models/invitation';
import type { DirectoryUser } from '../../domain/ports/user-directory.port';
import type { UserAdministrationDependencies } from '../auth-dependencies';

type InvitationAuthorityDependencies = Pick<
  UserAdministrationDependencies,
  'directory' | 'members' | 'bootstrapAdminEmails'
>;

interface InvitationAuthority {
  readonly isAllowed: boolean;
  /** The inviter's authority comes from verified deployment configuration, not from a stored membership. */
  readonly bootstrapAuthority: boolean;
}

const BOOTSTRAP: InvitationAuthority = { isAllowed: true, bootstrapAuthority: true };
const GRANTED: InvitationAuthority = { isAllowed: true, bootstrapAuthority: false };
const DENIED: InvitationAuthority = { isAllowed: false, bootstrapAuthority: false };

/** Only platform authority can offer the platform role; a website offer needs a manager of that website. */
function inviterManagesWebsite(
  deps: InvitationAuthorityDependencies,
  invitation: Invitation,
): AppResultAsync<boolean, InfrastructureAppError> {
  if (invitation.role === PLATFORM_ADMIN_ROLE) {
    return okAsync(false);
  }
  return deps.members
    .findRoles(invitation.invitedBy, invitation.tenantId)
    .map((roles) => roles.some((role) => permissionsForRole(role).includes('user.manage')));
}

/** Authority held through a stored membership: a platform administrator, or a manager of the offer's website. */
function hasStoredAuthority(
  deps: InvitationAuthorityDependencies,
  invitation: Invitation,
): AppResultAsync<boolean, InfrastructureAppError> {
  return deps.members
    .isPlatformAdmin(invitation.invitedBy)
    .andThen((isPlatform) =>
      isPlatform ? okAsync(true) : inviterManagesWebsite(deps, invitation),
    );
}

/**
 * Recheck before previewing or account setup as well as inside the grant transaction; revoked
 * offers are inert. Skips the directory lookup when no bootstrap admin emails are configured, or
 * reuses `preloadedInviter` when the caller already fetched it.
 */
export function resolveInvitationAuthority(
  deps: InvitationAuthorityDependencies,
  invitation: Invitation,
  preloadedInviter?: DirectoryUser | null,
): AppResultAsync<InvitationAuthority, InfrastructureAppError> {
  if (invitation.invitedBy === BOOTSTRAP_INVITER_ID) {
    const isCurrentBootstrap =
      invitation.role === PLATFORM_ADMIN_ROLE &&
      deps.bootstrapAdminEmails?.has(normalizeEmail(invitation.email)) === true;
    return okAsync(isCurrentBootstrap ? BOOTSTRAP : DENIED);
  }

  const checkStored = () =>
    hasStoredAuthority(deps, invitation).map((isAllowed) => (isAllowed ? GRANTED : DENIED));

  if ((deps.bootstrapAdminEmails?.size ?? 0) === 0) {
    return checkStored();
  }

  const inviterLookup =
    preloadedInviter !== undefined
      ? okAsync(preloadedInviter)
      : findAccount(deps.directory, invitation.invitedBy);

  return inviterLookup.andThen(
    (inviter): AppResultAsync<InvitationAuthority, InfrastructureAppError> =>
      inviter !== null && isConfiguredPlatformAdmin(deps.bootstrapAdminEmails, inviter)
        ? okAsync(BOOTSTRAP)
        : checkStored(),
  );
}
