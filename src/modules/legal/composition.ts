import 'server-only';

import { withAuditTrail } from '@modules/audit';
import { getAccessControl, getAuthQueries, toTenantId } from '@modules/auth';
import { listPagesForRelease } from '@modules/builder';
import { isComponentLegalRequirementId } from '@modules/component-platform';

import { systemClock } from '@lib/clock';
import { mapTiles, publicEnv } from '@lib/config';
import {
  resolveLegalInfrastructure,
  resolveLegalPlatformOperator,
  serverEnv,
} from '@lib/config/server';
import type { UnexpectedAppError } from '@lib/errors';
import { getRateLimiter } from '@lib/rate-limit';
import { err, ok, type AppResult } from '@lib/result';
import { isDefined, once } from '@lib/utils';

import { ProvisionInitialLegalProfile } from './application/commands/provision-initial-legal-profile';
import { SaveLegalProfile } from './application/commands/save-legal-profile';
import { BuildLegalReleaseSnapshot } from './application/queries/build-legal-release-snapshot';
import { GetPlatformLegalDocument } from './application/queries/get-platform-legal-document';
import { GetWebsiteLegalOverview } from './application/queries/get-website-legal-overview';
import {
  isValidStoredLegal,
  restoreSnapshotLegal,
} from './application/services/restore-snapshot-legal';
import { legalSnapshotInvalid } from './domain/errors/legal-errors';
import { AuthLegalAccess } from './infrastructure/access/auth-legal-access';
import {
  LEVEL_BY_EVENT,
  TRAIL_BY_EVENT,
  loggerLegalAuditLog,
} from './infrastructure/audit/logger-legal-audit-log';
import { PrismaLegalProfileRepository } from './infrastructure/prisma/prisma-legal-profile.repository';
import { BuilderLegalSource } from './infrastructure/source/builder-legal-source';

import type { ProvisionInitialLegalProfileInput } from './application/contracts/legal-inputs';
import type { SnapshotLegal } from './application/contracts/legal-snapshot';
import type {
  LegalReadDependencies,
  LegalRuntimeSettings,
  LegalSnapshotDependencies,
  LegalWriteDependencies,
} from './application/legal-dependencies';

const resolvePlatformAnalyticsProvider = (): string | null => {
  const providers = [
    publicEnv.NEXT_PUBLIC_POSTHOG_ENABLED ? 'PostHog' : null,
    publicEnv.NEXT_PUBLIC_CLOUDFLARE_ANALYTICS_ENABLED ? 'Cloudflare Web Analytics' : null,
  ].filter(isDefined);
  return providers.length > 0 ? providers.join(', ') : null;
};

const getLegalSettings = once<LegalRuntimeSettings>(() => ({
  externalMapsAllowed: mapTiles() !== null,
  analyticsEnabled:
    publicEnv.NEXT_PUBLIC_POSTHOG_ENABLED || publicEnv.NEXT_PUBLIC_CLOUDFLARE_ANALYTICS_ENABLED,
  analyticsProvider: resolvePlatformAnalyticsProvider(),
  sessionReplayEnabled: publicEnv.NEXT_PUBLIC_SENTRY_REPLAY_ENABLED,
  auditRetentionDays: serverEnv.AUDIT_RETENTION_DAYS,
  bookingRetentionDays: serverEnv.BOOKING_RETENTION_DAYS,
  sessionExpiresInSeconds: serverEnv.AUTH_SESSION_EXPIRES_IN_SECONDS,
  infrastructure: resolveLegalInfrastructure(serverEnv) ?? undefined,
}));

const getProfiles = once(() => new PrismaLegalProfileRepository(systemClock));
const getPageLegal = once(() => new BuilderLegalSource((id) => listPagesForRelease(id)));

const auditLog = withAuditTrail(loggerLegalAuditLog, {
  source: 'legal',
  levels: LEVEL_BY_EVENT,
  policy: TRAIL_BY_EVENT,
});

const getDependencies = once<LegalWriteDependencies & LegalReadDependencies>(() => ({
  access: new AuthLegalAccess(() => getAuthQueries(), getAccessControl()),
  profiles: getProfiles(),
  pageLegal: getPageLegal(),
  audit: auditLog,
  rateLimiter: getRateLimiter(),
  settings: getLegalSettings(),
}));

const getSnapshotDependencies = once<LegalSnapshotDependencies>(() => ({
  profiles: getProfiles(),
  pageLegal: getPageLegal(),
  settings: getLegalSettings(),
}));

const getProvisionInitialLegalProfile = once(
  () =>
    new ProvisionInitialLegalProfile({
      profiles: getProfiles(),
      audit: auditLog,
    }),
);

/** Module-to-module entry point for trusted callers (website provisioning); never exposed to clients. */
export function provisionInitialLegalProfile(input: ProvisionInitialLegalProfileInput) {
  return getProvisionInitialLegalProfile().execute(input);
}

export const getLegalCommands = once(() => ({
  saveLegalProfile: new SaveLegalProfile(getDependencies()),
}));

export const getLegalQueries = once(() => ({
  getWebsiteLegalOverview: new GetWebsiteLegalOverview(getDependencies()),
}));

/** Builds the immutable `SnapshotLegal` payload frozen inside a published website release. */
export const buildLegalReleaseSnapshot = once(
  () => new BuildLegalReleaseSnapshot(getSnapshotDependencies()),
);

/** Composes platform-level statutory notices (legal notice, privacy, accessibility, cookies, terms). */
export const getPlatformLegalDocument = once(
  () =>
    new GetPlatformLegalDocument({
      platformTenantId: toTenantId('civo-platform'),
      settings: getLegalSettings(),
      platformOperator: resolveLegalPlatformOperator(serverEnv),
    }),
);

/**
 * Restores and validates an immutable legal snapshot persisted on a published release.
 * Fails closed with `err(legal.snapshot_invalid)` when the stored payload is missing or corrupted.
 */
export function restoreStoredLegalSnapshot(
  stored: unknown,
): AppResult<SnapshotLegal, UnexpectedAppError> {
  const restored = restoreSnapshotLegal(stored, isComponentLegalRequirementId);
  return restored === null ? err(legalSnapshotInvalid()) : ok(restored);
}

/** Checks whether an opaque stored release payload is a structurally valid `SnapshotLegal`. */
export function isValidStoredLegalSnapshot(stored: unknown): boolean {
  return isValidStoredLegal(stored, isComponentLegalRequirementId);
}
