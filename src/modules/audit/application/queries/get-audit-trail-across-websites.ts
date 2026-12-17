import type { InfrastructureAppError } from '@lib/errors';
import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { authorizeWebsiteId, resolveAcrossWebsitesScope } from '../services/audit-scope-resolution';
import { readAuditTrail } from '../services/read-audit-trail';

import type { AuditFilter } from '../../domain/models/audit-filter';
import type { AuditScope } from '../../domain/models/audit-scope';
import type { AuditAccessError, ReadableWebsites } from '../../domain/ports/audit-access.port';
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
    const resolved: AppResultAsync<
      { readonly readable: ReadableWebsites; readonly scope: AuditScope },
      AuditAccessError
    > =
      filter.websiteId === null
        ? this.deps.access
            .listReadableWebsites()
            .andThen((readable) =>
              resolveAcrossWebsitesScope(this.deps, { readable, rawWebsiteId: null }).map(
                (scope) => ({ readable, scope }),
              ),
            )
        : ResultAsync.combine([
            this.deps.access.listReadableWebsites(),
            authorizeWebsiteId(this.deps, filter.websiteId),
          ] as const).map(([readable, websiteId]) => ({
            readable,
            scope: { kind: 'website', websiteId },
          }));

    return resolved.andThen(({ readable, scope }) =>
      readAuditTrail(this.deps, { scope, filter, options }).map((trail) => ({
        ...trail,
        reach: readable.isPlatform ? ('platform' as const) : ('websites' as const),
        websites: readable.websites,
        isWebsitesTruncated: readable.isTruncated,
      })),
    );
  }
}
