export {
  CONSENT_MAX_AGE_DAYS,
  CONSENT_MAX_AGE_MS,
  CONSENT_SCHEMA_VERSION,
  CONSENT_STORAGE_KEY,
  DEFAULT_CONSENT_CATEGORIES,
  buildConsentRecord,
  createDefaultConsentRecord,
  getConsentStorageKey,
} from './consent';
export type { ConsentCategories, ConsentDecisionSource, ConsentRecord } from './consent';
export { canLoadAnalytics, canLoadExternalMaps } from './consent-gates';
export { parseConsentRecord, serializeConsentRecord } from './consent-serialization';
export type { ParseConsentOptions } from './consent-serialization';
export {
  allowsOptionalAnalyticsOnRoute,
  allowsSessionReplayOnRoute,
  classifyRouteSensitivity,
} from './route-sensitivity';
export type { RouteSensitivity } from './route-sensitivity';
export { scrubTelemetryPayload, scrubUrlForTelemetry } from './telemetry-scrubber';
