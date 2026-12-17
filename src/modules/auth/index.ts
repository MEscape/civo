/**
 * Server-side public API of the auth module. Other modules and framework
 * entry points import from here and nowhere deeper. Components that run in
 * the browser import from `./client` instead: this file reaches server-only
 * code through `composition.ts` and must never end up in a client bundle.
 */

export { toActorId, toTenantId } from './domain/models/ids';
export type { ActorId, TenantId } from './domain/models/ids';
export { PERMISSIONS } from './domain/models/permission';
export type { Permission } from './domain/models/permission';
export type { ResourceScope } from './domain/models/authorize';
export type { Actor } from './domain/models/actor';
export { actorHasPermission } from './domain/models/authorize';

/** Authorization: every protected use case of every module receives this. */
export type { AuthorizationError, AuthorizationService } from './application/authorization-service';
export {
  getAccessControl,
  getAuditQueries,
  getAuthQueries,
  getCurrentTenantId,
  getHeldPermissions,
  isAuthEnabled,
} from './composition';
export type {
  AccessibleWebsites,
  EmployeeListing,
  EmployeeView,
  MemberSummaryView,
} from './application/contracts/user-views';

/** Framework entry points: the auth Route Handler and the page guard. */
export { authRouteHandlers, runAuthStartup } from './composition';
export { requireSignedIn } from './presentation/guards/require-signed-in';

export { authRoutes } from './presentation/routes';
export {
  parseAcceptInvitationPageParams,
  parseEmailVerifiedPageParams,
  parseResetPasswordPageParams,
  parseSignInPageParams,
} from './presentation/schemas/page-params-schema';

export { UsersAdministration } from './presentation/components/users/users-administration';
export { InviteUserAdministration } from './presentation/components/users/invite-user-administration';
export { MemberOverviewTile } from './presentation/components/users/member-overview-tile';
export { EmailVerificationResult } from './presentation/components/verification/email-verification-result';
export { ForgotPasswordForm } from './presentation/components/password/forgot-password-form';
export { ResetPasswordForm } from './presentation/components/password/reset-password-form';
export { ResetPasswordLinkMissing } from './presentation/components/password/reset-password-link-missing';
export { AuthShell } from './presentation/components/shared/auth-shell';
export { SignInForm } from './presentation/components/sign-in/sign-in-form';
export { SignOutButton } from './presentation/components/shared/sign-out-button';
export { AccountNavigation } from './presentation/components/profile/account-navigation';
export { ProfileAdministration } from './presentation/components/profile/profile-administration';
export { AcceptInvitationForm } from './presentation/components/invitations/accept-invitation-form';
export { InvitationLinkInvalid } from './presentation/components/invitations/invitation-link-invalid';
export { InvitationLinkMissing } from './presentation/components/invitations/invitation-link-missing';

export { default as enAuth } from './presentation/i18n/en.json';
export { default as deAuth } from './presentation/i18n/de.json';

export { loadMemberNames } from './presentation/components/users/load-member-names';
