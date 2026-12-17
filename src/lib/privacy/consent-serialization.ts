import { MS_PER_MINUTE, isBlank, isPlainObject, oneOf, parseJson, stringifyJson } from '@lib/utils';

import {
  CONSENT_MAX_AGE_MS,
  CONSENT_SCHEMA_VERSION,
  buildConsentRecord,
  normalizePolicyHash,
  type ConsentCategories,
  type ConsentDecisionSource,
  type ConsentRecord,
} from './consent';

const FUTURE_CLOCK_SKEW_MINUTES = 5;
/** Small tolerance for client/server clock drift; far-future timestamps cannot bypass TTL expiry. */
const MAX_FUTURE_CLOCK_SKEW_MS = FUTURE_CLOCK_SKEW_MINUTES * MS_PER_MINUTE;

const isConsentDecisionSource = oneOf<readonly ConsentDecisionSource[]>([
  'default',
  'banner_accept_all',
  'banner_reject_optional',
  'preferences_save',
]);

function parseOptionalBoolean(value: unknown): boolean | null {
  if (value === undefined) {
    return false;
  }
  return typeof value === 'boolean' ? value : null;
}

function parseCategories(rawCategories: unknown): Omit<ConsentCategories, 'necessary'> | null {
  if (!isPlainObject(rawCategories)) {
    return null;
  }
  const necessary = rawCategories['necessary'];
  const analytics = rawCategories['analytics'];
  const externalMedia = rawCategories['externalMedia'];
  const telemetryReplay = parseOptionalBoolean(rawCategories['telemetryReplay']);
  const marketing = parseOptionalBoolean(rawCategories['marketing']);
  if (
    necessary !== true ||
    typeof analytics !== 'boolean' ||
    typeof externalMedia !== 'boolean' ||
    telemetryReplay === null ||
    marketing === null
  ) {
    return null;
  }
  return { analytics, externalMedia, telemetryReplay, marketing };
}

/** Validation options when reading stored consent records. */
export interface ParseConsentOptions {
  readonly expectedPolicyHash?: string | undefined;
  readonly nowMs?: number | undefined;
}

function parseValidUpdatedAt(updatedAt: unknown, nowMs?: number): string | null {
  if (typeof updatedAt !== 'string' || isBlank(updatedAt)) {
    return null;
  }
  const updatedAtMs = Date.parse(updatedAt);
  if (Number.isNaN(updatedAtMs)) {
    return null;
  }
  if (nowMs !== undefined) {
    const ageMs = nowMs - updatedAtMs;
    if (ageMs > CONSENT_MAX_AGE_MS || ageMs < -MAX_FUTURE_CLOCK_SKEW_MS) {
      return null;
    }
  }
  return updatedAt;
}

function parseConsentEnvelope(
  parsed: Record<string, unknown>,
  options?: ParseConsentOptions,
): ConsentRecord | null {
  const version = parsed['version'];
  const updatedAt = parseValidUpdatedAt(parsed['updatedAt'], options?.nowMs);
  const source = parsed['source'];
  const rawHash = parsed['policyHash'];
  if (
    version !== CONSENT_SCHEMA_VERSION ||
    updatedAt === null ||
    !isConsentDecisionSource(source)
  ) {
    return null;
  }
  if (rawHash !== undefined && (typeof rawHash !== 'string' || isBlank(rawHash))) {
    return null;
  }

  const expectedHash = normalizePolicyHash(options?.expectedPolicyHash);
  const storedHash = normalizePolicyHash(rawHash);
  if (expectedHash !== undefined && storedHash !== expectedHash) {
    return null;
  }

  const categories = parseCategories(parsed['categories']);
  return categories === null
    ? null
    : buildConsentRecord(categories, source, { updatedAt, policyHash: storedHash });
}

/**
 * Parses and validates a persisted JSON consent string; returns `null` if missing,
 * invalid, expired (`CONSENT_MAX_AGE_MS`), future-dated beyond clock skew, or invalidated
 * by a mismatched `expectedPolicyHash`.
 */
export function parseConsentRecord(
  raw: string | null | undefined,
  options?: ParseConsentOptions,
): ConsentRecord | null {
  if (raw === null || raw === undefined || isBlank(raw)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = parseJson(raw);
  } catch {
    return null;
  }

  return isPlainObject(parsed) ? parseConsentEnvelope(parsed, options) : null;
}

/** Serializes a validated consent record for local persistence. */
export function serializeConsentRecord(record: ConsentRecord): string {
  return stringifyJson(record);
}
