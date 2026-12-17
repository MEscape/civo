import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { auditAccessDenied } from '../../domain/errors/audit-errors';
import {
  PLATFORM_AUDIT_SCOPE,
  websiteAuditScope,
  websitesAuditScope,
} from '../../domain/models/audit-scope';
import { parseWebsiteId } from '../../domain/models/ids';

import type { AuditScope } from '../../domain/models/audit-scope';
import type { WebsiteId } from '../../domain/models/ids';
import type { AuditAccessError, ReadableWebsites } from '../../domain/ports/audit-access.port';
import type { AuditReadDependencies } from '../audit-dependencies';

/**
 * Parses an untrusted website id from the request and verifies that the signed-in
 * reader holds `audit.read` in that website before any trail data is read.
 */
export function authorizeWebsiteId(
  deps: Pick<AuditReadDependencies, 'access'>,
  rawWebsiteId: string,
): AppResultAsync<WebsiteId, AuditAccessError> {
  return parseWebsiteId(rawWebsiteId).asyncAndThen((websiteId) =>
    deps.access.authorizeWebsite(websiteId).map(() => websiteId),
  );
}

/**
 * Resolves the scope of a cross-website read from the reader's authorized websites and optional
 * website filter. A named website is authorized on its own (so a truncated allowlist never blocks
 * a website the reader may read, and a forged id is refused like a missing one). Without a named
 * website, platform admins read the platform scope and others read strictly their allowlist; an
 * empty allowlist is refused, never widened.
 */
export function resolveAcrossWebsitesScope(
  deps: Pick<AuditReadDependencies, 'access'>,
  request: { readonly readable: ReadableWebsites; readonly rawWebsiteId: string | null },
): AppResultAsync<AuditScope, AuditAccessError> {
  const { readable, rawWebsiteId } = request;
  if (rawWebsiteId !== null) {
    return authorizeWebsiteId(deps, rawWebsiteId).map(websiteAuditScope);
  }
  if (readable.isPlatform) {
    return okAsync(PLATFORM_AUDIT_SCOPE);
  }
  const scope = websitesAuditScope(readable.websites.map((website) => website.id));
  return scope === null ? errAsync(auditAccessDenied()) : okAsync(scope);
}
