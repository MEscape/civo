import { logger } from '@lib/logger';
import type { AppResultAsync } from '@lib/result';
import { invariant, isValidUrl } from '@lib/utils';

import { toActorId } from '../../domain/models/ids';
import { PLATFORM_ADMIN_ROLE, isAnyRole } from '../../domain/models/role';
import { PLATFORM_TENANT_ID, readTenantHint } from '../../domain/models/tenant';

import type { Actor } from '../../domain/models/actor';
import type { Role } from '../../domain/models/role';
import type {
  CurrentActorError,
  CurrentActorProvider,
} from '../../domain/ports/current-actor-provider.port';

/** Clearly not a real id, so a leaked dev actor is obvious in logs and data. */
const DEV_ACTOR_ID = 'dev-actor-not-a-real-user';

const LOOPBACK_HOSTNAMES: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

const devLogger = logger.withContext({ module: 'auth.dev-actor' });

function isLoopbackUrl(appUrl: string): boolean {
  if (!isValidUrl(appUrl)) {
    return false;
  }
  const { hostname } = new URL(appUrl);
  return LOOPBACK_HOSTNAMES.has(hostname) || hostname.endsWith('.localhost');
}

/**
 * The actor used when `AUTH_ENABLED=false` (loopback-only, non-production).
 * Carries a real role and sets `platformAuthority: 'bootstrap'` when configured as `platform_admin`
 * so platform administration and name resolution behave identically to real bootstrap admins.
 */
export class DevCurrentActorProvider implements CurrentActorProvider {
  private readonly role: Role;
  private readonly getTenantHint: () => Promise<string | null>;

  constructor(options: {
    readonly role: string;
    readonly getTenantHint: () => Promise<string | null>;
    readonly nodeEnv: string;
    readonly appUrl: string;
  }) {
    invariant(
      options.nodeEnv !== 'production',
      'DevCurrentActorProvider must never be constructed in production.',
    );
    invariant(
      isLoopbackUrl(options.appUrl),
      'DevCurrentActorProvider may only run when the app URL is a loopback address.',
    );
    invariant(
      isAnyRole(options.role),
      `AUTH_DEV_ACTOR_ROLE "${options.role}" is not a known role.`,
    );
    this.role = options.role;
    this.getTenantHint = options.getTenantHint;
    devLogger.warn('auth.disabled_dev_actor_active', { role: options.role });
  }

  getCurrentActor(): AppResultAsync<Actor, CurrentActorError> {
    return readTenantHint(this.getTenantHint).map((hint) => ({
      id: toActorId(DEV_ACTOR_ID),
      tenantId: hint ?? PLATFORM_TENANT_ID,
      roles: [this.role],
      ...(this.role === PLATFORM_ADMIN_ROLE ? { platformAuthority: 'bootstrap' as const } : {}),
    }));
  }
}
