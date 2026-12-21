import 'server-only';

import { systemClock } from '@lib/clock';
import { serverEnv } from '@lib/config/server';
import { logger } from '@lib/logger';
import { okAsync } from '@lib/result';
import { MS_PER_DAY, once } from '@lib/utils';

import { PruneAuditTrail } from './application/commands/prune-audit-trail';
import { GetAuditDigest } from './application/queries/get-audit-digest';
import { GetAuditTrail } from './application/queries/get-audit-trail';
import { GetAuditTrailAcrossWebsites } from './application/queries/get-audit-trail-across-websites';
import { AuditTrailRecorder } from './application/services/audit-trail-recorder';
import { isEventRetained } from './domain/models/audit-trail-source';
import { loggerTrailAuditLog } from './infrastructure/audit/logger-trail-audit-log';
import { PrismaAuditTrailRepository } from './infrastructure/prisma/prisma-audit-trail.repository';

import type { AuditDependencies } from './application/audit-dependencies';
import type {
  AuditAccess,
  AuditQueries,
  AuditTrailSource,
  MemberNamesResolver,
} from './application/contracts/audit-views';

/**
 * Pure write-side dependencies for the audit module, shared by ingestion, retention, and reads.
 * Kept independent of `AuditAccess` so write-only callers never trigger read authorization.
 */
const getAuditWriteDependencies = once<AuditDependencies>(() => ({
  entries: new PrismaAuditTrailRepository(),
  clock: systemClock,
}));

const getRecorder = once(() => new AuditTrailRecorder(getAuditWriteDependencies()));

/**
 * Wraps a module's structured audit log so events allowed by its policy are also appended to the
 * durable trail. Wired once in each module's composition root; use cases never see the trail.
 */
export function withAuditTrail<E extends { readonly type: string }>(
  log: { record(event: E): void },
  source: AuditTrailSource<E['type']>,
): { record(event: E): void } {
  return {
    record(event) {
      log.record(event);
      if (!isEventRetained(source, event.type)) {
        return;
      }
      try {
        getRecorder().record(event, source);
      } catch (error) {
        // Contained on purpose: audit trail recording must never fail the business operation.
        logger.error('audit.trail_record_failed', error, {
          source: source.source,
          type: event.type,
        });
      }
    },
  };
}

/**
 * Enforces trail retention once at server start and then daily. Runs on the long-lived Node.js
 * process timer; `unref` ensures it never blocks graceful shutdown.
 */
export const startAuditRetention = once((): void => {
  const pruneAuditTrail = new PruneAuditTrail({
    ...getAuditWriteDependencies(),
    audit: loggerTrailAuditLog,
    retentionDays: serverEnv.AUDIT_RETENTION_DAYS,
  });
  const run = () => {
    void pruneAuditTrail.execute();
  };
  run();
  setInterval(run, MS_PER_DAY).unref();
});

const emptyMemberNames: MemberNamesResolver = () => okAsync({ names: [] });

/**
 * Builds an isolated read-side query set backed by an explicit `AuditAccess` adapter and optional
 * scoped member-name resolver. Holds no global mutable state so reads never depend on module load
 * order or bundler chunk boundaries.
 */
export function createAuditQueries(
  access: AuditAccess,
  resolveMemberNames: MemberNamesResolver = emptyMemberNames,
): AuditQueries {
  const readDependencies = { ...getAuditWriteDependencies(), access };
  return {
    getAuditTrail: new GetAuditTrail(readDependencies),
    getAuditTrailAcrossWebsites: new GetAuditTrailAcrossWebsites(readDependencies),
    getAuditDigest: new GetAuditDigest(readDependencies),
    resolveMemberNames,
  };
}
