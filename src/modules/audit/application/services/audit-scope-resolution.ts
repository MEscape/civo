import type { ForbiddenAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';

import { auditAccessDenied } from '../../domain/errors/audit-errors';
import { PLATFORM_AUDIT_SCOPE, websitesAuditScope } from '../../domain/models/audit-scope';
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
 * Resolves the unfiltered cross-website scope from the reader's authorized websites:
 * platform administrators read the platform scope, others read strictly their allowlist,
 * and an empty allowlist is refused rather than widened.
 */
export function resolveUnfilteredAcrossWebsitesScope(
  readable: ReadableWebsites,
): AppResult<AuditScope, ForbiddenAppError> {
  if (readable.isPlatform) {
    return ok(PLATFORM_AUDIT_SCOPE);
  }
  const scope = websitesAuditScope(readable.websites.map((website) => website.id));
  return scope === null ? err(auditAccessDenied()) : ok(scope);
}
