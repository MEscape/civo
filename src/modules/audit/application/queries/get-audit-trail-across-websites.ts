import type { InfrastructureAppError } from '@lib/errors';
import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { websiteAuditScope } from '../../domain/models/audit-scope';
import { parseWebsiteId } from '../../domain/models/ids';
import { resolveUnfilteredAcrossWebsitesScope } from '../services/audit-scope-resolution';
import { readAuditTrail } from '../services/read-audit-trail';

import type { AuditFilter } from '../../domain/models/audit-filter';
import type { AuditScope } from '../../domain/models/audit-scope';
import type { AuditAccessError, ReadableWebsites } from '../../domain/ports/audit-access.port';
import type { AuditReadDependencies } from '../audit-dependencies';
import type { AuditAcrossWebsitesView, AuditPageOptions } from '../contracts/audit-views';

interface ResolvedAcrossWebsites {
  readonly readable: ReadableWebsites;
  readonly scope: AuditScope;
}

/**
 * One page of the trail across websites under a filter, newest first. Scope is derived from the
 * reader's authorization, never from unverified request input.
 *
 * @authorization system Accessible websites are resolved through the AuditAccess port before reading.
 */
export class GetAuditTrailAcrossWebsites {
  constructor(private readonly deps: AuditReadDependencies) {}

  execute(
    filter: AuditFilter,
    options: AuditPageOptions = {},
  ): AppResultAsync<AuditAcrossWebsitesView, AuditAccessError | InfrastructureAppError> {
    return this.resolveScope(filter.websiteId).andThen(({ readable, scope }) =>
      readAuditTrail(this.deps, { scope, filter, options }).map((trail) => ({
        ...trail,
        reach: readable.isPlatform ? ('platform' as const) : ('websites' as const),
        websites: readable.websites,
        isWebsitesTruncated: readable.isTruncated,
      })),
    );
  }

  private resolveScope(
    rawWebsiteId: string | null,
  ): AppResultAsync<ResolvedAcrossWebsites, AuditAccessError> {
    if (rawWebsiteId !== null) {
      return parseWebsiteId(rawWebsiteId).asyncAndThen((websiteId) =>
        ResultAsync.combine([
          this.deps.access.listReadableWebsites(),
          this.deps.access.authorizeWebsite(websiteId),
        ] as const).map(([readable]) => ({
          readable,
          scope: websiteAuditScope(websiteId),
        })),
      );
    }

    return this.deps.access
      .listReadableWebsites()
      .andThen((readable) =>
        resolveUnfilteredAcrossWebsitesScope(readable).map((scope) => ({ readable, scope })),
      );
  }
}
