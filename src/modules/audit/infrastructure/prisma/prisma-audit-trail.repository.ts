import { createPersistenceFailures, dateToInstant, db, toJsonValue } from '@lib/db';
import type { InfrastructureAppError } from '@lib/errors';
import { offsetOf, toPage } from '@lib/pagination';
import type { Page, PageRequest } from '@lib/pagination';
import { err, fromThrowableAsync, ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isDefined, literalGuard } from '@lib/utils';

import { AUDIT_ERROR_CODES } from '../../domain/errors/audit-errors';
import { AUDIT_SOURCES } from '../../domain/models/audit-entry';
import { isValidActorId, toActorId } from '../../domain/models/ids';

import {
  ACTOR_KIND_RECORD,
  AUDIT_ENTRY_SELECT,
  SEVERITY_RECORD,
  toAuditEntry,
} from './audit-trail-record-mapper';

import type { AuditActor, AuditEntry, NewAuditEntry } from '../../domain/models/audit-entry';
import type { AuditScope } from '../../domain/models/audit-scope';
import type { ActorId, WebsiteId } from '../../domain/models/ids';
import type {
  AuditCriteria,
  AuditDayCount,
  AuditFacetCriteria,
  AuditTrailRepository,
  AuditTypeCount,
  TruncatedAuditList,
} from '../../domain/ports/audit-trail.repository';

const failures = createPersistenceFailures({
  module: 'audit.persistence',
  code: AUDIT_ERROR_CODES.persistenceFailed,
  subject: 'AuditEntry',
});

const isSource = literalGuard(AUDIT_SOURCES);

/** The equality part of a filter on the actor. */
function actorWhere(actor: AuditActor | null) {
  if (actor === null) {
    return {};
  }
  return actor.kind === 'member'
    ? { actorKind: ACTOR_KIND_RECORD.member, actorId: actor.id }
    : { actorKind: ACTOR_KIND_RECORD[actor.kind] };
}

/**
 * The entries a scope covers: one website, an authorized allowlist, or (the platform's scope) every
 * website, restricted to sources this build recognizes so every read describes the same rows.
 *
 * @owner-scope platform The platform scope reads every website and can only be named, never defaulted to: `AuditScope` has no absent value, a website scope pins `websiteId`, and an allowlist pins `websiteId IN (...)` and cannot be empty.
 */
function knownEntriesInScope(scope: AuditScope) {
  const entries = db.orm.public.AuditEntry;
  const knownSources = [...AUDIT_SOURCES];
  switch (scope.kind) {
    case 'platform':
      return entries.where({}).where((entry) => entry.source.in(knownSources));
    case 'website':
      return entries
        .where({ websiteId: scope.websiteId })
        .where((entry) => entry.source.in(knownSources));
    case 'websites':
      return entries
        .where((entry) => entry.websiteId.in([...scope.websiteIds]))
        .where((entry) => entry.source.in(knownSources));
  }
}

/** The entries of the scope that match the criteria. */
function matching(
  scope: AuditScope,
  criteria: AuditFacetCriteria & Partial<Pick<AuditCriteria, 'source' | 'type'>>,
) {
  const equal = knownEntriesInScope(scope).where({
    ...(criteria.source === undefined || criteria.source === null
      ? {}
      : { source: criteria.source }),
    ...(criteria.type === undefined || criteria.type === null ? {} : { type: criteria.type }),
    ...(criteria.onlyWarnings ? { severity: SEVERITY_RECORD.warn } : {}),
    ...actorWhere(criteria.actor),
  });
  const { since } = criteria;
  return since === null
    ? equal
    : equal.where((entry) => entry.occurredAt.gte(dateToInstant(since)));
}

/**
 * Prisma-backed trail, the only place that touches `db` for it. Every read
 * names its scope (one website, an authorized allowlist, or the platform), filters
 * to known `AUDIT_SOURCES`, and is bounded; failures are infrastructure only and logged once.
 */
export class PrismaAuditTrailRepository implements AuditTrailRepository {
  append(entry: NewAuditEntry): AppResultAsync<void, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        db.orm.public.AuditEntry.select('id').create({
          websiteId: entry.websiteId,
          source: entry.source,
          type: entry.type,
          severity: SEVERITY_RECORD[entry.severity],
          actorKind: ACTOR_KIND_RECORD[entry.actor.kind],
          actorId: entry.actor.kind === 'member' ? entry.actor.id : null,
          details: toJsonValue(entry.details),
          occurredAt: dateToInstant(entry.occurredAt),
        }),
      failures.infraOnly('append'),
    ).map(() => undefined);
  }

  list(
    scope: AuditScope,
    criteria: AuditCriteria,
    page: PageRequest,
  ): AppResultAsync<Page<AuditEntry>, InfrastructureAppError> {
    return fromThrowableAsync(async () => {
      const [counted, records] = await Promise.all([
        matching(scope, criteria).aggregate((aggregate) => ({ total: aggregate.count() })),
        matching(scope, criteria)
          .select(...AUDIT_ENTRY_SELECT)
          // `id` breaks ties so the order is stable between requests.
          .orderBy([(entry) => entry.occurredAt.desc(), (entry) => entry.id.desc()])
          .limit(page.pageSize)
          .offset(offsetOf(page))
          .all(),
      ]);
      const entries = records.map(toAuditEntry).filter(isDefined);
      // `matching` excludes the areas the mapper cannot name, so a shorter page would mean the two
      // disagree: fail instead of showing fewer entries than the total promises.
      return { entries, total: counted.total, isMapped: entries.length === records.length };
    }, failures.infraOnly('list')).andThen(({ entries, total, isMapped }) =>
      isMapped
        ? ok(toPage(entries, total, page))
        : err(
            failures.infraOnly('list')(
              new Error('An audit entry matched the query but could not be mapped.'),
            ),
          ),
    );
  }

  countByType(
    scope: AuditScope,
    criteria: AuditFacetCriteria,
    limit: number,
  ): AppResultAsync<TruncatedAuditList<AuditTypeCount>, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        matching(scope, criteria)
          .groupBy('source', 'type')
          .orderBy([(entry) => entry.source.asc(), (entry) => entry.type.asc()])
          // One more than asked: the extra row is how a cut-off is told from an exact fit.
          .limit(limit + 1)
          .aggregate((aggregate) => ({ count: aggregate.count() })),
      failures.infraOnly('countByType'),
    ).map((rows) => {
      const valid = rows.flatMap(({ source, type, count }) =>
        isSource(source) ? [{ source, type, count }] : [],
      );
      return {
        items: valid.slice(0, limit),
        isTruncated: valid.length > limit,
      };
    });
  }

  /** @owner-scope platform The scope names the website, an authorized allowlist, or the platform's own: see `knownEntriesInScope`. */
  listMemberIds(
    scope: AuditScope,
    limit: number,
  ): AppResultAsync<TruncatedAuditList<ActorId>, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        knownEntriesInScope(scope)
          .where({ actorKind: ACTOR_KIND_RECORD.member })
          .where((entry) => entry.actorId.isNotNull())
          .groupBy('actorId')
          .orderBy((entry) => entry.actorId.asc())
          .limit(limit + 1)
          .aggregate((aggregate) => ({ count: aggregate.count() })),
      failures.infraOnly('listMemberIds'),
    ).map((rows) => {
      const valid = rows.flatMap(({ actorId }) =>
        actorId !== null && isValidActorId(actorId) ? [toActorId(actorId)] : [],
      );
      return {
        items: valid.slice(0, limit),
        isTruncated: valid.length > limit,
      };
    });
  }

  countPerDay(
    websiteId: WebsiteId,
    since: Date,
  ): AppResultAsync<readonly AuditDayCount[], InfrastructureAppError> {
    return fromThrowableAsync(async () => {
      // Grouping by a computed day is beyond the ORM's groupBy; `AUDIT_SOURCES` are closed lowercase literals with no commas.
      const perDay = db.raw.sql`
        SELECT to_char("occurredAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
               count(*)::int AS total,
               count(*) FILTER (WHERE "severity" = ${SEVERITY_RECORD.warn})::int AS warnings
          FROM "AuditEntry"
         WHERE "websiteId" = ${websiteId}
           AND "source" = ANY(string_to_array(${AUDIT_SOURCES.join(',')}, ','))
           AND "occurredAt" >= ${since.toISOString()}::timestamptz
         GROUP BY 1
         ORDER BY 1`
        .returnsRow({
          day: { codecId: 'pg/text@1', nullable: false },
          total: { codecId: 'pg/int4@1', nullable: false },
          warnings: { codecId: 'pg/int4@1', nullable: false },
        })
        .build();
      return db.runtime().query(perDay);
    }, failures.infraOnly('countPerDay'));
  }

  /** @owner-scope platform Retention is a job of the platform: it removes old entries of every website. */
  deleteOlderThan(cutoff: Date): AppResultAsync<number, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        db.orm.public.AuditEntry.where((entry) =>
          entry.occurredAt.lt(dateToInstant(cutoff)),
        ).deleteAndCount(),
      failures.infraOnly('deleteOlderThan'),
    );
  }
}
