import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { loadClampedPage, resolvePageRequest } from '@lib/pagination';
import { Result, ResultAsync, err, ok } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';

import { AUDIT_VALIDATION_CODES, auditFieldInvalid } from '../../domain/errors/audit-errors';
import {
  AUDIT_EVENT_TYPE_MAX_LENGTH,
  AUDIT_EVENT_TYPE_PATTERN,
  sinceOf,
} from '../../domain/models/audit-filter';
import { parseActorId } from '../../domain/models/ids';
import { AUDIT_PAGE_LIMITS, MAX_AUDIT_MEMBERS, MAX_AUDIT_TYPES } from '../audit-limits';
import { toAuditEntryView } from '../audit-view-mappers';

import type { AuditActor } from '../../domain/models/audit-entry';
import type { AuditActorFilter, AuditFilter } from '../../domain/models/audit-filter';
import type { AuditScope } from '../../domain/models/audit-scope';
import type { AuditFacetCriteria } from '../../domain/ports/audit-trail.repository';
import type { AuditDependencies } from '../audit-dependencies';
import type { AuditPageOptions, AuditTrailView } from '../contracts/audit-views';

/** A member's id comes from the address, so it is checked like any other id. */
function actorOf(
  filter: AuditActorFilter | null,
): AppResult<AuditActor | null, ValidationAppError> {
  if (filter?.kind !== 'member') {
    return ok(filter);
  }
  return parseActorId(filter.id).map((id) => ({ kind: 'member', id }));
}

function validateEventType(type: string | null): AppResult<string | null, ValidationAppError> {
  if (type === null) {
    return ok(null);
  }
  return type.length <= AUDIT_EVENT_TYPE_MAX_LENGTH && AUDIT_EVENT_TYPE_PATTERN.test(type)
    ? ok(type)
    : err(auditFieldInvalid('type', AUDIT_VALIDATION_CODES.idInvalid));
}

/**
 * One page of the trail within `scope` under a filter, newest first, with the counts per event
 * type and the members the filter can offer. The three reads are independent and run together, and
 * all three start from the same `scope`, so the page, its total and the facets cover the same
 * entries. The scope is already authorized: the use cases that name it check the reader first, and
 * nothing here widens it.
 */
export function readAuditTrail(
  deps: AuditDependencies,
  request: {
    readonly scope: AuditScope;
    readonly filter: AuditFilter;
    readonly options: AuditPageOptions;
  },
): AppResultAsync<AuditTrailView, ValidationAppError | InfrastructureAppError> {
  const { scope, filter, options } = request;
  const { entries, clock } = deps;
  const requested = resolvePageRequest(options, AUDIT_PAGE_LIMITS);
  const readAt = clock.now();
  const since = sinceOf(filter.period, readAt);

  return Result.combine([actorOf(filter.actor), validateEventType(filter.type)]).asyncAndThen(
    ([actor, type]) => {
      const shared: AuditFacetCriteria = { actor, since, onlyWarnings: filter.onlyWarnings };
      return ResultAsync.combine([
        loadClampedPage(requested, (pageRequest) =>
          entries.list(scope, { ...shared, source: filter.source, type }, pageRequest),
        ),
        entries.countByType(scope, shared, MAX_AUDIT_TYPES),
        entries.listMemberIds(scope, MAX_AUDIT_MEMBERS),
      ] as const).map(([page, types, members]) => ({
        entries: { ...page, items: page.items.map(toAuditEntryView) },
        types: types.items,
        isTypesTruncated: types.isTruncated,
        memberIds: members.items,
        isMembersTruncated: members.isTruncated,
        readAt,
      }));
    },
  );
}
