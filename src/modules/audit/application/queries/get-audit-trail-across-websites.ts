import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { resolveAcrossWebsitesScope } from '../services/audit-scope-resolution';
import { readAuditTrail } from '../services/read-audit-trail';

import type { AuditFilter } from '../../domain/models/audit-filter';
import type { AuditAccessError } from '../../domain/ports/audit-access.port';
import type { AuditReadDependencies } from '../audit-dependencies';
import type { AuditAcrossWebsitesView, AuditPageOptions } from '../contracts/audit-views';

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
    return this.deps.access.listReadableWebsites().andThen((readable) =>
      resolveAcrossWebsitesScope(this.deps, { readable, rawWebsiteId: filter.websiteId })
        .andThen((scope) => readAuditTrail(this.deps, { scope, filter, options }))
        .map((trail) => ({
          ...trail,
          reach: readable.isPlatform ? ('platform' as const) : ('websites' as const),
          websites: readable.websites,
          isWebsitesTruncated: readable.isTruncated,
        })),
    );
  }
}
