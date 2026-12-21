import { isUuid, normalizeUuid } from '@lib/utils';

// Kept local intentionally to match `privacy/route-sensitivity.ts` under `architecture/layer-imports`.
const LOCALE_SEGMENTS: ReadonlySet<string> = new Set(['de', 'en']);
const TENANT_SECTIONS: ReadonlySet<string> = new Set(['websites', 'bookings']);

/**
 * The request header that carries the website a request is about.
 *
 * Server code cannot see the address of the page it renders, and the actor is resolved far from
 * the route, so `proxy.ts` (the one place that sees every address) copies the website out of the
 * path into this header. It is a SELECTOR, never a credential: the proxy overwrites whatever the
 * client sent, a platform administrator, who may work in any website anyway, is the only one it
 * moves, and a member is moved only to a website they already belong to. Every use case still
 * authorizes against the server-side session (route-protection.md).
 */
export const TENANT_HINT_HEADER = 'x-civo-tenant';

/**
 * Whether a value has the shape of a website id. A website is issued a UUID, as `randomUUID()` and
 * the database default both produce, and a website is its tenant. Requiring that exact shape, not
 * "any token", is what keeps the platform's own screens (`/websites/users`, `/websites/audit`) and
 * the reserved scopes (`platform`, `unassigned`) from being read as a website. Both ends of the
 * header use it: the proxy that writes it and the actor provider that reads it.
 */
export function isWebsiteId(value: string): boolean {
  return isUuid(value);
}

/**
 * The website an admin address names (`/<locale>/websites/<id>/...` or `/<locale>/bookings/<id>/...`),
 * or `null`. The path must start with a known locale, then `websites` or `bookings`, then a UUID.
 * Query strings and fragments are ignored; the list (`/websites`), platform screens beside it, API
 * paths, and published subsites (`/s/websites/<uuid>`) name no website.
 *
 * Keep this in step with `websiteRoutes` (`modules/website`); a test walks that table.
 */
export function tenantHintFromPathname(pathname: string): string | null {
  const separator = pathname.search(/[?#]/);
  const cleanPath = separator === -1 ? pathname : pathname.slice(0, separator);
  const [locale, section, candidate] = cleanPath.split('/').filter((segment) => segment !== '');

  if (locale === undefined || !LOCALE_SEGMENTS.has(locale)) {
    return null;
  }
  if (section === undefined || !TENANT_SECTIONS.has(section)) {
    return null;
  }
  if (candidate === undefined) {
    return null;
  }
  return normalizeUuid(candidate);
}
