import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isUuid, normalizeUuid } from '@lib/utils';

import { toTenantId } from './ids';

import type { TenantId } from './ids';

/**
 * Where a platform administrator stands when no website is open: a scope
 * with no data of its own. Platform memberships live under it too.
 */
export const PLATFORM_TENANT_ID = toTenantId('platform');

/** Where someone with no membership stands. Holds nothing, so every permission is denied. */
export const UNASSIGNED_TENANT_ID = toTenantId('unassigned');

/**
 * Canonical website-tenant id predicate shared across domain, application, and boundary schemas.
 * Reserved scopes (`platform`, `unassigned`) are not UUIDs and are automatically rejected.
 */
export function isValidWebsiteTenantId(raw: string): boolean {
  return isUuid(raw);
}

/**
 * Brands and lowercases a website tenant UUID that arrived with a request; `null` when it is
 * invalid or names one of the reserved platform/unassigned scopes.
 */
export function parseTenantHint(raw: string | null): TenantId | null {
  if (raw === null) {
    return null;
  }
  const normalized = normalizeUuid(raw);
  return normalized === null ? null : toTenantId(normalized);
}

/**
 * The website a request is about (`x-civo-tenant`, set by the proxy from the address).
 *
 * A header that cannot be read or parsed is no hint, and never a failure: a hint can only narrow what
 * a request is about, never widen it. A synchronous throw from `getTenantHint` counts the same as a
 * rejected promise.
 */
export function readTenantHint(
  getTenantHint: () => Promise<string | null>,
): AppResultAsync<TenantId | null, never> {
  return ResultAsync.fromSafePromise(
    (async () => parseTenantHint(await getTenantHint()))().catch(() => null),
  );
}
