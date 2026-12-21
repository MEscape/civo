import type { ForbiddenAppError } from '@lib/errors';
import { ResultAsync, err, ok } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';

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

interface ResolvedAcrossWebsitesScope {
  readonly readable: ReadableWebsites;
  readonly scope: AuditScope;
}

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
function resolveUnfilteredAcrossWebsitesScope(
  readable: ReadableWebsites,
): AppResult<AuditScope, ForbiddenAppError> {
  if (readable.isPlatform) {
    return ok(PLATFORM_AUDIT_SCOPE);
  }
  const scope = websitesAuditScope(readable.websites.map((website) => website.id));
  return scope === null ? err(auditAccessDenied()) : ok(scope);
}

/**
 * Resolves the authorized read scope for a cross-website trail query.
 * When `rawWebsiteId` is present, it is parsed and authorized independently so a website omitted
 * from a truncated selector can still be read, while an unauthorized or malformed id is refused.
 */
export function resolveAcrossWebsitesScope(
  deps: Pick<AuditReadDependencies, 'access'>,
  rawWebsiteId: string | null,
): AppResultAsync<ResolvedAcrossWebsitesScope, AuditAccessError> {
  if (rawWebsiteId !== null) {
    return parseWebsiteId(rawWebsiteId).asyncAndThen((websiteId) =>
      ResultAsync.combine([
        deps.access.listReadableWebsites(),
        deps.access.authorizeWebsite(websiteId),
      ] as const).map(([readable]) => ({
        readable,
        scope: websiteAuditScope(websiteId),
      })),
    );
  }

  return deps.access
    .listReadableWebsites()
    .andThen((readable) =>
      resolveUnfilteredAcrossWebsitesScope(readable).map((scope) => ({ readable, scope })),
    );
}
