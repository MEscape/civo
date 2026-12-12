import { MS_PER_DAY, isBlank } from '@lib/utils';

/** Schema version for persisted browser consent records. */
export const CONSENT_SCHEMA_VERSION = 1;

/** Browser `localStorage` key storing the citizen/visitor consent choice. */
export const CONSENT_STORAGE_KEY = 'civo_privacy_consent_v1';

/** Number of days before a saved consent choice expires and must be re-confirmed. */
export const CONSENT_MAX_AGE_DAYS = 180;

/** Consent record maximum lifetime in milliseconds (180 days). */
export const CONSENT_MAX_AGE_MS = CONSENT_MAX_AGE_DAYS * MS_PER_DAY;

/** Returns a scoped `localStorage` key so tenant websites isolate consent choices from the platform. */
export function getConsentStorageKey(scopeKey?: string): string {
  if (scopeKey === undefined || isBlank(scopeKey)) {
    return CONSENT_STORAGE_KEY;
  }
  const trimmed = scopeKey.trim();
  if (trimmed === 'platform') {
    return CONSENT_STORAGE_KEY;
  }
  return `${CONSENT_STORAGE_KEY}:${trimmed.replace(/[^a-zA-Z0-9:_-]/g, '_')}`;
}

/** Origin of a consent record: initial default, banner buttons, or granular preferences. */
export type ConsentDecisionSource =
  'default' | 'banner_accept_all' | 'banner_reject_optional' | 'preferences_save';

/** Strictly necessary processing stays on; optional categories default to `false`. */
export interface ConsentCategories {
  readonly necessary: true;
  readonly analytics: boolean;
  readonly externalMedia: boolean;
  readonly telemetryReplay: boolean;
  readonly marketing: boolean;
}

/** Versioned, auditable client-side consent decision record. */
export interface ConsentRecord {
  readonly version: number;
  readonly updatedAt: string;
  readonly source: ConsentDecisionSource;
  readonly categories: ConsentCategories;
  readonly policyHash?: string | undefined;
}

/** Conservative GDPR/TDDDG §25 default: strictly necessary only. */
export const DEFAULT_CONSENT_CATEGORIES: ConsentCategories = {
  necessary: true,
  analytics: false,
  externalMedia: false,
  telemetryReplay: false,
  marketing: false,
};

/** Constructs a fresh default consent record with all optional categories disabled. */
export function createDefaultConsentRecord(updatedAt: string): ConsentRecord {
  return {
    version: CONSENT_SCHEMA_VERSION,
    updatedAt,
    source: 'default',
    categories: DEFAULT_CONSENT_CATEGORIES,
  };
}

export function normalizePolicyHash(policyHash: string | undefined): string | undefined {
  return policyHash !== undefined && !isBlank(policyHash) ? policyHash.trim() : undefined;
}

/** Explicit timestamp and optional policy hash metadata for a consent record. */
export interface ConsentRecordMeta {
  readonly updatedAt: string;
  readonly policyHash?: string | undefined;
}

/** Builds a consent record from explicit optional category choices and timestamp/hash metadata. */
export function buildConsentRecord(
  categories: Omit<ConsentCategories, 'necessary'>,
  source: ConsentDecisionSource,
  meta: ConsentRecordMeta,
): ConsentRecord {
  const normalizedHash = normalizePolicyHash(meta.policyHash);

  return {
    version: CONSENT_SCHEMA_VERSION,
    updatedAt: meta.updatedAt,
    source,
    categories: {
      necessary: true,
      analytics: categories.analytics,
      externalMedia: categories.externalMedia,
      telemetryReplay: categories.telemetryReplay,
      marketing: categories.marketing,
    },
    ...(normalizedHash !== undefined ? { policyHash: normalizedHash } : {}),
  };
}
