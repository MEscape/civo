import 'server-only';

import { randomUUID } from 'node:crypto';

import { headers } from 'next/headers';

import { createAuditQueries, withAuditTrail } from '@modules/audit';
import type { AuditQueries } from '@modules/audit';

import type { Locale } from '@i18n';

import { systemClock } from '@lib/clock';
import { APP_IDENTITY, publicEnv } from '@lib/config';
import { serverEnv } from '@lib/config/server';
import { logger } from '@lib/logger';
import { getMailTransport } from '@lib/mail/server';
import { getClientAddressProvider, getRateLimiter } from '@lib/rate-limit';
import { errAsync } from '@lib/result';
import { toLocalizedPath } from '@lib/seo';
import { getObjectStore } from '@lib/storage/server';
import { TENANT_HINT_HEADER } from '@lib/tenancy';
import { MS_PER_SECOND, once } from '@lib/utils';

import { createAuthorizationService } from './application/authorization-service';
import { AcceptInvitation } from './application/commands/accept-invitation';
import { AdmitLinkRequest } from './application/commands/admit-link-request';
import { GrantPlatformAdmin } from './application/commands/grant-platform-admin';
import { InviteBootstrapAdmins } from './application/commands/invite-bootstrap-admins';
import { InviteUser } from './application/commands/invite-user';
import { RemoveUserAccess } from './application/commands/remove-user-access';
import { RequestPasswordReset } from './application/commands/request-password-reset';
import { ResetPassword } from './application/commands/reset-password';
import { RevokeInvitation } from './application/commands/revoke-invitation';
import { RevokePlatformAdmin } from './application/commands/revoke-platform-admin';
import { SetUserAccess } from './application/commands/set-user-access';
import { SignIn } from './application/commands/sign-in';
import { SignOut } from './application/commands/sign-out';
import { UpdateOwnProfile } from './application/commands/update-own-profile';
import { AuthorizeWebsiteAccess } from './application/queries/authorize-website-access';
import { GetCurrentActor } from './application/queries/get-current-actor';
import { GetMemberSummary } from './application/queries/get-member-summary';
import { GetOwnProfile } from './application/queries/get-own-profile';
import { ListAccessibleWebsites } from './application/queries/list-accessible-websites';
import { ListEmployees } from './application/queries/list-employees';
import { ListInvitations } from './application/queries/list-invitations';
import { ListManageableWebsites } from './application/queries/list-manageable-websites';
import { ListPlatformUsers } from './application/queries/list-platform-users';
import { ListReachablePermissions } from './application/queries/list-reachable-permissions';
import { ListUsers } from './application/queries/list-users';
import { PreviewInvitation } from './application/queries/preview-invitation';
import { ResolveMemberNames } from './application/queries/resolve-member-names';
import { AUTH_ERROR_CODES, unauthenticated } from './domain/errors/auth-errors';
import { AuthAuditAccess } from './infrastructure/access/auth-audit-access';
import {
  LEVEL_BY_EVENT,
  TRAIL_BY_EVENT,
  loggerSecurityAuditLog,
} from './infrastructure/audit/logger-security-audit-log';
import { requireAuthCredentials, toAuthSettings } from './infrastructure/better-auth/auth-settings';
import { authenticationApiFrom } from './infrastructure/better-auth/better-auth-authentication-api';
import { BetterAuthAuthenticator } from './infrastructure/better-auth/better-auth-authenticator';
import { BetterAuthCurrentActorProvider } from './infrastructure/better-auth/better-auth-current-actor-provider';
import { BetterAuthProfileAccount } from './infrastructure/better-auth/better-auth-profile-account';
import { sessionSourceFrom } from './infrastructure/better-auth/better-auth-session-source';
import { createAuth } from './infrastructure/better-auth/create-auth';
import { createAuthRouteHandlers } from './infrastructure/better-auth/create-auth-route-handlers';
import {
  memoizePerRequest,
  requestScoped,
} from './infrastructure/better-auth/current-actor-request-scope';
import { Sha256TokenGenerator } from './infrastructure/crypto/sha256-token-generator';
import { DevCurrentActorProvider } from './infrastructure/dev/dev-current-actor-provider';
import { TransactionalAuthMailer } from './infrastructure/mail/transactional-auth-mailer';
import { UnconfiguredAuthMailer } from './infrastructure/mail/unconfigured-auth-mailer';
import { getAuthPool } from './infrastructure/pg/auth-pool';
import { PgUserDirectory } from './infrastructure/pg/pg-user-directory';
import { PrismaInvitationRepository } from './infrastructure/prisma/prisma-invitation.repository';
import { PrismaMembershipRepository } from './infrastructure/prisma/prisma-membership.repository';
import { PrismaTenantRepository } from './infrastructure/prisma/prisma-tenant.repository';
import { StoredProfileImages } from './infrastructure/storage/stored-profile-images';
import { authRoutes } from './presentation/routes';

import type { AuthenticationDependencies } from './application/auth-dependencies';
import type { AuthorizationService } from './application/authorization-service';
import type { ProfileDependencies } from './application/profile-dependencies';
import type { AuthMailer } from './domain/ports/auth-mailer.port';
import type { Authenticator } from './domain/ports/authenticator.port';
import type { CurrentActorProvider } from './domain/ports/current-actor-provider.port';
import type { MembershipRepository } from './domain/ports/membership.repository';
import type { BetterAuthInstance } from './infrastructure/better-auth/create-auth';

/**
 * The raw website hint header set by `proxy.ts`. `domain/models/tenant.ts` (`readTenantHint`)
 * validates and normalizes it once, so the composition root never duplicates tenant-id parsing.
 */
async function readTenantHintHeader(): Promise<string | null> {
  return (await headers()).get(TENANT_HINT_HEADER);
}

const DISABLED_AUTHENTICATOR: Authenticator = {
  signIn: () => errAsync(unauthenticated()),
  signUp: () => errAsync(unauthenticated()),
  signOut: () => errAsync(unauthenticated()),
  requestPasswordReset: () => errAsync(unauthenticated()),
  resetPassword: () => errAsync(unauthenticated()),
};

function buildMailer(): AuthMailer {
  const transport = getMailTransport();
  if (transport === null) {
    return new UnconfiguredAuthMailer();
  }
  const urlOf = (locale: Locale, path: string) =>
    new URL(toLocalizedPath(locale, path), publicEnv.NEXT_PUBLIC_APP_URL);
  return new TransactionalAuthMailer(transport, {
    appName: APP_IDENTITY.name,
    invitationLink: (locale, token) => {
      const link = urlOf(locale, authRoutes.acceptInvitation());
      link.searchParams.set('token', token);
      return link.toString();
    },
    signInLink: (locale) => urlOf(locale, authRoutes.signIn()).toString(),
  });
}

const getMailer = once<AuthMailer>(buildMailer);
const getMemberships = once<MembershipRepository>(() => new PrismaMembershipRepository());

const getPool = once(() =>
  getAuthPool({
    databaseUrl: requireAuthCredentials(serverEnv).databaseUrl,
    maxConnections: serverEnv.AUTH_DATABASE_POOL_SIZE,
    connectionTimeoutMs: serverEnv.DATABASE_POOL_TIMEOUT_SECONDS * MS_PER_SECOND,
    statementTimeoutMs: serverEnv.DATABASE_STATEMENT_TIMEOUT_SECONDS * MS_PER_SECOND,
    reuseAcrossReloads: serverEnv.NODE_ENV !== 'production',
  }),
);

/** Whether real authentication runs. Pages for sign-in and sign-up use it to answer 404 when it does not. */
export const isAuthEnabled: boolean = serverEnv.AUTH_ENABLED;

/** The module's audit port: its log lines, and the trail the website's audit page reads. */
const auditLog = withAuditTrail(loggerSecurityAuditLog, {
  source: 'auth',
  levels: LEVEL_BY_EVENT,
  policy: TRAIL_BY_EVENT,
});

/** The Better Auth instance. Throws when auth is disabled: there is nothing to hand out. */
const getAuth = once<BetterAuthInstance>(() => {
  if (!serverEnv.AUTH_ENABLED) {
    throw new Error('Better Auth is not available while AUTH_ENABLED=false.');
  }
  return createAuth(toAuthSettings(serverEnv), {
    pool: getPool(),
    mailer: getMailer(),
    audit: auditLog,
  });
});

function buildCurrentActorProvider(): CurrentActorProvider {
  return serverEnv.AUTH_ENABLED
    ? new BetterAuthCurrentActorProvider({
        sessions: sessionSourceFrom(getAuth),
        memberships: getMemberships(),
        getHeaders: () => headers(),
        sessionMaxLifetimeMs: serverEnv.AUTH_SESSION_MAX_LIFETIME_SECONDS * MS_PER_SECOND,
        clock: systemClock,
        platformAdminEmails: new Set(serverEnv.AUTH_PLATFORM_ADMIN_EMAILS),
        getTenantHint: readTenantHintHeader,
      })
    : requestScoped(
        () =>
          new DevCurrentActorProvider({
            role: serverEnv.AUTH_DEV_ACTOR_ROLE,
            getTenantHint: readTenantHintHeader,
            nodeEnv: serverEnv.NODE_ENV,
            appUrl: publicEnv.NEXT_PUBLIC_APP_URL,
          }),
      );
}

/** One memoized provider per process, shared by authorization and the actor query. */
const getCurrentActorProvider = once(() => memoizePerRequest(buildCurrentActorProvider()));

/** What use cases of other modules receive. Per-request state lives in `headers()`. */
export const getAccessControl = once<AuthorizationService>(() =>
  createAuthorizationService({
    currentActor: getCurrentActorProvider(),
    audit: auditLog,
  }),
);

/** The disabled account adapter also refuses direct action calls when real authentication is off. */
const getProfileDependencies = once<ProfileDependencies>(() => ({
  authorization: getAccessControl(),
  account: serverEnv.AUTH_ENABLED
    ? new BetterAuthProfileAccount({ getApi: () => getAuth().api, getHeaders: () => headers() })
    : { read: () => errAsync(unauthenticated()), update: () => errAsync(unauthenticated()) },
  images: new StoredProfileImages({ getStore: getObjectStore, newId: randomUUID }),
  rateLimiter: getRateLimiter(),
  audit: auditLog,
}));

export const getProfileCommands = once(() => ({
  updateOwnProfile: new UpdateOwnProfile(getProfileDependencies()),
}));

const getAdministrationDependencies = once(() => ({
  bootstrapAdminEmails: new Set(serverEnv.AUTH_PLATFORM_ADMIN_EMAILS),
  authorization: getAccessControl(),
  members: getMemberships(),
  directory: new PgUserDirectory(getPool),
  invitations: new PrismaInvitationRepository(),
  tokens: new Sha256TokenGenerator(),
  mailer: getMailer(),
  audit: auditLog,
  clock: systemClock,
  tenants: new PrismaTenantRepository(),
}));

export const getAuthQueries = once(() => {
  const currentActor = getCurrentActorProvider();
  const admin = getAdministrationDependencies();
  return {
    getCurrentActor: new GetCurrentActor({ currentActor }),
    getOwnProfile: new GetOwnProfile(getProfileDependencies()),
    listUsers: new ListUsers(admin),
    resolveMemberNames: serverEnv.AUTH_ENABLED
      ? new ResolveMemberNames(admin)
      : ({ execute: () => errAsync(unauthenticated()) } satisfies Pick<
          ResolveMemberNames,
          'execute'
        >),
    listEmployees: new ListEmployees(admin),
    listInvitations: new ListInvitations(admin),
    getMemberSummary: new GetMemberSummary(admin),
    previewInvitation: new PreviewInvitation({ ...admin, currentActor }),
    listPlatformUsers: new ListPlatformUsers(admin),
    listManageableWebsites: new ListManageableWebsites(admin),
    listAccessibleWebsites: new ListAccessibleWebsites(admin),
    listReachablePermissions: new ListReachablePermissions(admin),
    authorizeWebsiteAccess: new AuthorizeWebsiteAccess(admin),
  } as const;
});

/**
 * Wires audit's read queries to auth's access and scoped member-name adapters explicitly.
 * Lives in auth's composition root (preserving `auth -> audit` without a cycle or mutable globals).
 */
export const getAuditQueries = once<AuditQueries>(() =>
  createAuditQueries(new AuthAuditAccess(getAuthQueries), (memberIds, scope) =>
    getAuthQueries().resolveMemberNames.execute(memberIds, scope),
  ),
);

const getAuthenticationDependencies = once((): AuthenticationDependencies => ({
  authenticator: serverEnv.AUTH_ENABLED
    ? new BetterAuthAuthenticator({
        api: authenticationApiFrom(getAuth),
        getHeaders: () => headers(),
        paths: {
          afterEmailVerification: authRoutes.emailVerified(),
          passwordReset: authRoutes.resetPassword(),
        },
      })
    : DISABLED_AUTHENTICATOR,
  rateLimiter: getRateLimiter(),
  clientAddress: getClientAddressProvider(() => headers()),
  audit: auditLog,
}));

export const getAuthCommands = once(() => {
  const dependencies = getAuthenticationDependencies();
  const administration = getAdministrationDependencies();

  return {
    signIn: new SignIn(dependencies),
    admitLinkRequest: new AdmitLinkRequest(dependencies),
    signOut: new SignOut(dependencies),
    requestPasswordReset: new RequestPasswordReset(dependencies),
    resetPassword: new ResetPassword(dependencies),
    inviteUser: new InviteUser({ ...administration, rateLimiter: getRateLimiter() }),
    setUserAccess: new SetUserAccess(administration),
    removeUserAccess: new RemoveUserAccess(administration),
    grantPlatformAdmin: new GrantPlatformAdmin(administration),
    revokePlatformAdmin: new RevokePlatformAdmin(administration),
    revokeInvitation: new RevokeInvitation(administration),
    acceptInvitation: new AcceptInvitation({
      ...dependencies,
      ...administration,
      currentActor: getCurrentActorProvider(),
      bootstrapAdminEmails: administration.bootstrapAdminEmails,
    }),
  } as const;
});

/** For `app/api/auth/[...all]/route.ts`: the emailed links are the HTTP consumer. */
export const authRouteHandlers = createAuthRouteHandlers({
  isEnabled: serverEnv.AUTH_ENABLED,
  getAuth,
  admit: () => getAuthCommands().admitLinkRequest.execute(),
});

/** Matches `I18N_CONFIG.defaultLocale` without importing runtime i18n into the module root. */
const BOOTSTRAP_MAIL_LOCALE: Locale = 'en';

/**
 * Work the server does once when it starts: invites configured bootstrap platform administrators
 * who do not yet have accounts. Failures are logged, never thrown.
 */
export async function runAuthStartup(): Promise<void> {
  const emails = serverEnv.AUTH_PLATFORM_ADMIN_EMAILS;
  if (!serverEnv.AUTH_ENABLED || emails.length === 0) {
    return;
  }
  if (serverEnv.MAIL_PROVIDER === 'none') {
    logger.warn('auth.bootstrap_skipped', { reason: 'MAIL_PROVIDER is none' });
    return;
  }
  try {
    const outcome = await new InviteBootstrapAdmins(getAdministrationDependencies()).execute({
      emails,
      locale: BOOTSTRAP_MAIL_LOCALE,
    });
    if (outcome.isOk()) {
      const { invited, skipped, failed } = outcome.value;
      logger.info('auth.bootstrap_platform_admins', { invited, skipped, failed });
    }
  } catch {
    logger.error('auth.bootstrap_failed', {
      kind: 'infrastructure',
      code: AUTH_ERROR_CODES.invitationFailed,
    });
  }
}
