import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { websiteAuditScope } from '../../domain/models/audit-scope';
import { authorizeWebsiteId } from '../services/audit-scope-resolution';
import { readAuditTrail } from '../services/read-audit-trail';

import type { AuditFilter } from '../../domain/models/audit-filter';
import type { AuditAccessError } from '../../domain/ports/audit-access.port';
import type { AuditReadDependencies } from '../audit-dependencies';
import type { AuditPageOptions, AuditTrailView } from '../contracts/audit-views';

/**
 * One page of ONE website's trail under a filter, newest first, with the counts per event type and
 * the members the filter can offer. Access is checked before anything is read, and the filter's
 * `websiteId` is ignored because `rawWebsiteId` names the target website.
 *
 * @authorization system Access is verified through the AuditAccess port before reading.
 */
export class GetAuditTrail {
  constructor(private readonly deps: AuditReadDependencies) {}

  execute(
    rawWebsiteId: string,
    filter: AuditFilter,
    options: AuditPageOptions = {},
  ): AppResultAsync<AuditTrailView, AuditAccessError | InfrastructureAppError> {
    return authorizeWebsiteId(this.deps, rawWebsiteId).andThen((websiteId) =>
      readAuditTrail(this.deps, { scope: websiteAuditScope(websiteId), filter, options }),
    );
  }
}
