import { normalizeEmail } from './credentials';

import type { ActorId, TenantId } from './ids';
import type { Role } from './role';

/**
 * Who is acting, and in what capacity within one tenant. Nothing here comes
 * from an authentication library: a provider session type in this file
 * would tie the whole application to that provider.
 *
 * `roles` is already resolved for `tenantId`, so an Actor is only
 * meaningful for the tenant it carries and must never be reused for
 * another.
 */
export interface Actor {
  readonly id: ActorId;
  readonly tenantId: TenantId;
  readonly roles: readonly Role[];
  /** Trusted origin of platform authority, resolved from the session rather than request input. */
  readonly platformAuthority?: 'bootstrap' | 'membership';
}

/**
 * Single source of truth for whether an account holds bootstrap platform authority via verified
 * operator configuration (`AUTH_PLATFORM_ADMIN_EMAILS`). Shared by actor resolution and admin checks.
 */
export function isConfiguredPlatformAdmin(
  configuredEmails: ReadonlySet<string> | undefined,
  account: { readonly email: string; readonly emailVerified: boolean },
): boolean {
  return account.emailVerified && configuredEmails?.has(normalizeEmail(account.email)) === true;
}
