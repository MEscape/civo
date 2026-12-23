import type { Clock } from '@lib/clock';
import type { ClientAddressProvider, RateLimiter } from '@lib/rate-limit';

import type { AuthorizationService } from './authorization-service';
import type { AuthMailer } from '../domain/ports/auth-mailer.port';
import type { Authenticator } from '../domain/ports/authenticator.port';
import type { CurrentActorProvider } from '../domain/ports/current-actor-provider.port';
import type { InvitationRepository } from '../domain/ports/invitation.repository';
import type { MembershipRepository } from '../domain/ports/membership.repository';
import type { SecurityAuditLog } from '../domain/ports/security-audit-log.port';
import type { TenantRepository } from '../domain/ports/tenant.repository';
import type { TokenGenerator } from '../domain/ports/token-generator.port';
import type { UserDirectory } from '../domain/ports/user-directory.port';

/**
 * What every unauthenticated flow (sign-in, accepting an invitation, password reset) is
 * built from. They have no actor, so there is no authorization service;
 * the rate limiter, counting against the caller's address and the account
 * the flow names, takes its place as the gate.
 */
export interface AuthenticationDependencies {
  readonly authenticator: Authenticator;
  readonly rateLimiter: RateLimiter;
  readonly clientAddress: ClientAddressProvider;
  readonly audit: SecurityAuditLog;
}

export interface CurrentActorDependencies {
  readonly currentActor: CurrentActorProvider;
}

/** Full administration dependency bag wired by `composition.ts`; individual use cases take narrow slices. */
export interface UserAdministrationDependencies {
  readonly bootstrapAdminEmails: ReadonlySet<string>;
  readonly authorization: AuthorizationService;
  readonly members: MembershipRepository;
  readonly directory: UserDirectory;
  readonly invitations: InvitationRepository;
  readonly tokens: TokenGenerator;
  readonly mailer: AuthMailer;
  readonly audit: SecurityAuditLog;
  readonly clock: Clock;
  readonly tenants: TenantRepository;
}

/** What mailing the deployment's platform administrators at start needs: no actor, only stores and the mailer. */
export interface BootstrapDependencies {
  readonly directory: UserDirectory;
  readonly invitations: InvitationRepository;
  readonly tokens: TokenGenerator;
  readonly mailer: AuthMailer;
  readonly audit: SecurityAuditLog;
  readonly clock: Clock;
}

/** What inviting a person is built from: administration, plus a budget for the mail it sends. */
export interface InviteUserDependencies extends UserAdministrationDependencies {
  readonly rateLimiter: RateLimiter;
}

export interface PlatformAdminGrantDependencies {
  readonly authorization: AuthorizationService;
  readonly members: MembershipRepository;
  readonly directory: UserDirectory;
  readonly audit: SecurityAuditLog;
}

export interface PlatformAdminRevokeDependencies extends PlatformAdminGrantDependencies {
  readonly bootstrapAdminEmails: ReadonlySet<string>;
}

export interface InvitationRevokeDependencies {
  readonly authorization: AuthorizationService;
  readonly members: MembershipRepository;
  readonly invitations: InvitationRepository;
  readonly audit: SecurityAuditLog;
}

export type MemberSummaryDependencies = Pick<
  UserAdministrationDependencies,
  'authorization' | 'members' | 'invitations' | 'clock' | 'audit'
>;

export type EmployeeListDependencies = Pick<
  UserAdministrationDependencies,
  'authorization' | 'members' | 'directory' | 'audit'
>;

export type InvitationListDependencies = Pick<
  UserAdministrationDependencies,
  'authorization' | 'members' | 'invitations' | 'tenants' | 'clock' | 'audit'
>;

export type UserListDependencies = Pick<
  UserAdministrationDependencies,
  'authorization' | 'members' | 'directory' | 'tenants' | 'audit' | 'bootstrapAdminEmails'
>;

export type MemberNamesDependencies = Pick<
  UserAdministrationDependencies,
  'authorization' | 'members' | 'directory' | 'audit' | 'bootstrapAdminEmails'
>;

/** What the platform-wide user listing is built from: who may ask, auditing, and the stores it reads. */
export type PlatformUserListDependencies = Pick<
  UserAdministrationDependencies,
  'authorization' | 'members' | 'directory' | 'audit' | 'bootstrapAdminEmails'
>;

/** What website-scoped authorization and website selectors need: who asks, memberships, website names, and denial auditing. */
export type WebsiteAccessDependencies = Pick<
  UserAdministrationDependencies,
  'authorization' | 'members' | 'tenants' | 'audit'
>;

/** What capability discovery across websites needs: the signed-in actor and membership existence checks. */
export type ReachablePermissionsDependencies = Pick<
  UserAdministrationDependencies,
  'authorization' | 'members'
>;

/** What changing a person's access to a website from outside it is built from: also whether the website exists. */
export interface PlatformAccessDependencies {
  readonly authorization: AuthorizationService;
  readonly members: MembershipRepository;
  readonly directory: UserDirectory;
  readonly tenants: TenantRepository;
  readonly audit: SecurityAuditLog;
}

/** What accepting an invitation is built from: the unauthenticated flows plus the invitation and membership stores. */
export interface AcceptInvitationDependencies
  extends
    AuthenticationDependencies,
    Pick<
      UserAdministrationDependencies,
      | 'invitations'
      | 'tokens'
      | 'members'
      | 'directory'
      | 'clock'
      | 'tenants'
      | 'bootstrapAdminEmails'
    > {
  readonly currentActor: CurrentActorProvider;
}

/** What looking at an invitation needs: its token, expiry, inviter authority, and the public website name. */
export type PreviewInvitationDependencies = Pick<
  UserAdministrationDependencies,
  'invitations' | 'tokens' | 'clock' | 'tenants' | 'directory' | 'members' | 'bootstrapAdminEmails'
> & { readonly currentActor: CurrentActorProvider };
