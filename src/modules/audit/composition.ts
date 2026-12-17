import 'server-only';

import { systemClock } from '@lib/clock';
import { serverEnv } from '@lib/config/server';
import { errAsync, okAsync } from '@lib/result';
import { MS_PER_DAY, once } from '@lib/utils';

import { PruneAuditTrail } from './application/commands/prune-audit-trail';
import { GetAuditDigest } from './application/queries/get-audit-digest';
import { GetAuditTrail } from './application/queries/get-audit-trail';
import { GetAuditTrailAcrossWebsites } from './application/queries/get-audit-trail-across-websites';
import { AuditTrailRecorder } from './application/services/audit-trail-recorder';
import { auditAccessNotConfigured } from './domain/errors/audit-errors';
import { loggerTrailAuditLog } from './infrastructure/audit/logger-trail-audit-log';
import { PrismaAuditTrailRepository } from './infrastructure/prisma/prisma-audit-trail.repository';

import type { AuditDependencies } from './application/audit-dependencies';
import type {
  AuditAccess,
  AuditReaders,
  AuditTrailSource,
  MemberNamesResolver,
  MemberNamesScope,
} from './application/contracts/audit-views';

export type { MemberNamesResolver, MemberNamesScope } from './application/contracts/audit-views';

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
      getRecorder().record(event, source);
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

/**
 * Read-side composition root for the audit module.
 * Until `setAuditAccessAdapter` is registered by the application's auth composition boundary,
 * reads fail loudly with `audit.access_not_configured` (never silently pretending 404 / empty).
 */
interface AuditQueries extends AuditReaders {
  readonly getAuditTrail: GetAuditTrail;
  readonly getAuditTrailAcrossWebsites: GetAuditTrailAcrossWebsites;
  readonly getAuditDigest: GetAuditDigest;
  readonly resolveMemberNames: MemberNamesResolver;
}

const unconfiguredAccess: AuditAccess = {
  authorizeWebsite: () => errAsync(auditAccessNotConfigured()),
  listReadableWebsites: () => errAsync(auditAccessNotConfigured()),
};

let configured: {
  readonly access: AuditAccess;
  readonly resolveMemberNames: MemberNamesResolver | undefined;
} = {
  access: unconfiguredAccess,
  resolveMemberNames: undefined,
};

/**
 * Registers the access and member name resolution adapters into the audit module.
 * Called by the auth module's composition root (and server startup) so audit has no static
 * dependency on auth. Omitting `resolveMemberNames` preserves any previously registered resolver.
 */
export function setAuditAccessAdapter(
  access: AuditAccess,
  resolveMemberNames?: MemberNamesResolver,
): void {
  configured = {
    access,
    resolveMemberNames: resolveMemberNames ?? configured.resolveMemberNames,
  };
}

/** Resets registered adapters to the unconfigured fail-loud state; intended for test isolation. */
export function resetAuditAccessAdapter(): void {
  configured = {
    access: unconfiguredAccess,
    resolveMemberNames: undefined,
  };
}

const dynamicAccess: AuditAccess = {
  authorizeWebsite: (websiteId) => configured.access.authorizeWebsite(websiteId),
  listReadableWebsites: () => configured.access.listReadableWebsites(),
};

/**
 * Builds an explicit reader set backed by `access`. An explicit `resolveMemberNames` takes
 * precedence; otherwise falls back to the registered resolver or an empty result (so unit tests
 * supplying only `access` do not require a name resolver).
 */
export function createAuditQueries(
  access: AuditAccess,
  resolveMemberNames?: MemberNamesResolver,
): AuditQueries {
  const readDependencies = { ...getAuditWriteDependencies(), access };
  return {
    getAuditTrail: new GetAuditTrail(readDependencies),
    getAuditTrailAcrossWebsites: new GetAuditTrailAcrossWebsites(readDependencies),
    getAuditDigest: new GetAuditDigest(readDependencies),
    resolveMemberNames: (memberIds: readonly string[], scope?: MemberNamesScope) =>
      (resolveMemberNames ?? configured.resolveMemberNames)?.(memberIds, scope) ??
      okAsync({ names: [] }),
  };
}

/** The canonical audit queries used by server pages and loaders; built once on first use. */
export const getAuditQueries = once<AuditQueries>(() => createAuditQueries(dynamicAccess));
