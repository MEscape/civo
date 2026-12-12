import type { ComponentLegalRequirementId } from '@modules/component-platform';

import type { MessageCatalog } from '@i18n';

import { fieldPath } from '@lib/errors';
import type { NestedKeyOf } from '@lib/errors';

import {
  LEGAL_ERROR_CODES as ERRORS,
  LEGAL_VALIDATION_CODES as VALIDATION,
  type AccessibilityMethod,
  type AccessibilityStatus,
  type BundeslandCode,
  type ConsentCategoryKey,
  type JurisdictionCountry,
  type LegalDocumentKind,
  type LegalEntityKind,
  type LegalErrorCode,
  type LegalValidationCode,
  type RequiredLegalActionCode,
  type RequiredLegalActionSeverity,
  type ThirdCountryTransferKind,
} from '../../application/contracts/legal-constraints';

type LegalCode = LegalErrorCode | LegalValidationCode;
export type ValidLegalMessageKey = NestedKeyOf<MessageCatalog['legal']>;

/**
 * Codes -> translation keys, relative to the `legal` namespace.
 * @keep Architecture tooling inspects this named export for error-code coverage.
 */
export const MESSAGE_KEY_BY_CODE = {
  [ERRORS.invalidInput]: fieldPath('errors', 'invalidInput'),
  [ERRORS.sourceFailed]: fieldPath('errors', 'infrastructure'),
  [ERRORS.persistenceFailed]: fieldPath('errors', 'infrastructure'),
  [ERRORS.snapshotInvalid]: fieldPath('errors', 'unexpected'),
  [ERRORS.rateLimited]: fieldPath('errors', 'rateLimited'),
  [ERRORS.limiterFailed]: fieldPath('errors', 'infrastructure'),
  [VALIDATION.websiteIdInvalid]: fieldPath('validation', 'websiteIdInvalid'),
  [VALIDATION.organizationRequired]: fieldPath('validation', 'organizationRequired'),
  [VALIDATION.addressIncomplete]: fieldPath('validation', 'addressIncomplete'),
  [VALIDATION.contactInvalid]: fieldPath('validation', 'contactInvalid'),
  [VALIDATION.emailInvalid]: fieldPath('validation', 'emailInvalid'),
  [VALIDATION.urlInvalid]: fieldPath('validation', 'urlInvalid'),
  [VALIDATION.dateInvalid]: fieldPath('validation', 'dateInvalid'),
  [VALIDATION.processorInvalid]: fieldPath('validation', 'processorInvalid'),
  [VALIDATION.valueTooLong]: fieldPath('validation', 'valueTooLong'),
} as const satisfies Record<LegalCode, ValidLegalMessageKey>;

/** @keep Architecture tooling inspects this named fallback export. */
export const GENERIC_ERROR_MESSAGE_KEY = fieldPath('errors', 'unexpected');
const FORBIDDEN_ERROR_MESSAGE_KEY = fieldPath('errors', 'forbidden');
const PERMISSION_DENIED_CODE = 'auth.permission_denied';

type MessageKey =
  | (typeof MESSAGE_KEY_BY_CODE)[LegalCode]
  | typeof GENERIC_ERROR_MESSAGE_KEY
  | typeof FORBIDDEN_ERROR_MESSAGE_KEY;

function isLegalCode(code: string): code is LegalCode {
  return Object.hasOwn(MESSAGE_KEY_BY_CODE, code);
}

export function messageKeyForCode(code: string): MessageKey {
  if (code === PERMISSION_DENIED_CODE) {
    return FORBIDDEN_ERROR_MESSAGE_KEY;
  }
  return isLegalCode(code) ? MESSAGE_KEY_BY_CODE[code] : GENERIC_ERROR_MESSAGE_KEY;
}

export const COUNTRY_MESSAGE_KEYS = {
  DE: fieldPath('options', 'countries', 'DE'),
} as const satisfies Record<JurisdictionCountry, ValidLegalMessageKey>;

export const COUNTRY_NAME_MESSAGE_KEYS = {
  DE: fieldPath('options', 'countryNames', 'DE'),
} as const satisfies Record<JurisdictionCountry, ValidLegalMessageKey>;

export const BUNDESLAND_MESSAGE_KEYS = {
  'DE-BW': fieldPath('options', 'bundeslaender', 'DE-BW'),
  'DE-BY': fieldPath('options', 'bundeslaender', 'DE-BY'),
  'DE-BE': fieldPath('options', 'bundeslaender', 'DE-BE'),
  'DE-BB': fieldPath('options', 'bundeslaender', 'DE-BB'),
  'DE-HB': fieldPath('options', 'bundeslaender', 'DE-HB'),
  'DE-HH': fieldPath('options', 'bundeslaender', 'DE-HH'),
  'DE-HE': fieldPath('options', 'bundeslaender', 'DE-HE'),
  'DE-MV': fieldPath('options', 'bundeslaender', 'DE-MV'),
  'DE-NI': fieldPath('options', 'bundeslaender', 'DE-NI'),
  'DE-NW': fieldPath('options', 'bundeslaender', 'DE-NW'),
  'DE-RP': fieldPath('options', 'bundeslaender', 'DE-RP'),
  'DE-SL': fieldPath('options', 'bundeslaender', 'DE-SL'),
  'DE-SN': fieldPath('options', 'bundeslaender', 'DE-SN'),
  'DE-ST': fieldPath('options', 'bundeslaender', 'DE-ST'),
  'DE-SH': fieldPath('options', 'bundeslaender', 'DE-SH'),
  'DE-TH': fieldPath('options', 'bundeslaender', 'DE-TH'),
} as const satisfies Record<BundeslandCode, ValidLegalMessageKey>;

export const ENTITY_KIND_MESSAGE_KEYS = {
  public_body: fieldPath('options', 'entityKinds', 'public_body'),
  private_organization: fieldPath('options', 'entityKinds', 'private_organization'),
} as const satisfies Record<LegalEntityKind, ValidLegalMessageKey>;

export const ACCESSIBILITY_STATUS_MESSAGE_KEYS = {
  fully_compliant: fieldPath('options', 'accessibilityStatuses', 'fully_compliant'),
  partially_compliant: fieldPath('options', 'accessibilityStatuses', 'partially_compliant'),
  non_compliant: fieldPath('options', 'accessibilityStatuses', 'non_compliant'),
} as const satisfies Record<AccessibilityStatus, ValidLegalMessageKey>;

export const ACCESSIBILITY_METHOD_MESSAGE_KEYS = {
  self_assessment: fieldPath('options', 'accessibilityMethods', 'self_assessment'),
  third_party_assessment: fieldPath('options', 'accessibilityMethods', 'third_party_assessment'),
  bitv_test: fieldPath('options', 'accessibilityMethods', 'bitv_test'),
} as const satisfies Record<AccessibilityMethod, ValidLegalMessageKey>;

export const DOCUMENT_KIND_MESSAGE_KEYS = {
  privacy: fieldPath('documents', 'kinds', 'privacy'),
  'legal-notice': fieldPath('documents', 'kinds', 'legalNotice'),
  accessibility: fieldPath('documents', 'kinds', 'accessibility'),
  'cookie-policy': fieldPath('documents', 'kinds', 'cookiePolicy'),
  terms: fieldPath('documents', 'kinds', 'terms'),
} as const satisfies Record<LegalDocumentKind, ValidLegalMessageKey>;

export const SEVERITY_MESSAGE_KEYS = {
  blocking: fieldPath('compliance', 'severities', 'blocking'),
  warning: fieldPath('compliance', 'severities', 'warning'),
  info: fieldPath('compliance', 'severities', 'info'),
} as const satisfies Record<RequiredLegalActionSeverity, ValidLegalMessageKey>;

export const REQUIRED_ACTION_MESSAGE_KEYS = {
  missing_controller_identity: fieldPath('compliance', 'actions', 'missing_controller_identity'),
  missing_controller_contact: fieldPath('compliance', 'actions', 'missing_controller_contact'),
  missing_mstv_responsible: fieldPath('compliance', 'actions', 'missing_mstv_responsible'),
  missing_commercial_register: fieldPath('compliance', 'actions', 'missing_commercial_register'),
  missing_public_dpo: fieldPath('compliance', 'actions', 'missing_public_dpo'),
  missing_accessibility_feedback: fieldPath(
    'compliance',
    'actions',
    'missing_accessibility_feedback',
  ),
  missing_accessibility_dates: fieldPath('compliance', 'actions', 'missing_accessibility_dates'),
  missing_analytics_provider: fieldPath('compliance', 'actions', 'missing_analytics_provider'),
  missing_processor_safeguards: fieldPath('compliance', 'actions', 'missing_processor_safeguards'),
  external_maps_disclosure_active: fieldPath(
    'compliance',
    'actions',
    'external_maps_disclosure_active',
  ),
  session_replay_high_risk: fieldPath('compliance', 'actions', 'session_replay_high_risk'),
  bfsg_compliance_required: fieldPath('compliance', 'actions', 'bfsg_compliance_required'),
  bavaria_authority_split_public: fieldPath(
    'compliance',
    'actions',
    'bavaria_authority_split_public',
  ),
  bavaria_authority_split_private: fieldPath(
    'compliance',
    'actions',
    'bavaria_authority_split_private',
  ),
} as const satisfies Record<RequiredLegalActionCode, ValidLegalMessageKey>;

export const CONSENT_CATEGORY_MESSAGE_KEYS = {
  essential: fieldPath('consent', 'categories', 'essential'),
  external_maps: fieldPath('consent', 'categories', 'external_maps'),
  analytics: fieldPath('consent', 'categories', 'analytics'),
  telemetry_replay: fieldPath('consent', 'categories', 'telemetry_replay'),
  marketing: fieldPath('consent', 'categories', 'marketing'),
} as const satisfies Record<ConsentCategoryKey, ValidLegalMessageKey>;

export const CONSENT_DEFAULT_PROVIDER_KEYS = {
  essential: fieldPath('consent', 'defaultProviders', 'essential'),
  external_maps: fieldPath('consent', 'defaultProviders', 'external_maps'),
  analytics: fieldPath('consent', 'defaultProviders', 'analytics'),
  telemetry_replay: fieldPath('consent', 'defaultProviders', 'telemetry_replay'),
  marketing: fieldPath('consent', 'defaultProviders', 'marketing'),
} as const satisfies Record<ConsentCategoryKey, ValidLegalMessageKey>;

export const THIRD_COUNTRY_TRANSFER_KEYS = {
  mapbox_tiles: fieldPath('transfers', 'mapbox_tiles'),
  external_media: fieldPath('transfers', 'external_media'),
} as const satisfies Record<ThirdCountryTransferKind, ValidLegalMessageKey>;

interface CapabilityKeySet {
  readonly label: ValidLegalMessageKey;
  readonly summary: ValidLegalMessageKey;
  readonly basisPublic: ValidLegalMessageKey;
  readonly basisPrivate: ValidLegalMessageKey;
}

export const CAPABILITY_MESSAGE_KEYS = {
  citizen_booking_form: {
    label: fieldPath('capabilities', 'citizen_booking_form', 'label'),
    summary: fieldPath('capabilities', 'citizen_booking_form', 'summary'),
    basisPublic: fieldPath('capabilities', 'citizen_booking_form', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'citizen_booking_form', 'basisPrivate'),
  },
  transactional_email_notifications: {
    label: fieldPath('capabilities', 'transactional_email_notifications', 'label'),
    summary: fieldPath('capabilities', 'transactional_email_notifications', 'summary'),
    basisPublic: fieldPath('capabilities', 'transactional_email_notifications', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'transactional_email_notifications', 'basisPrivate'),
  },
  citizen_data_retention: {
    label: fieldPath('capabilities', 'citizen_data_retention', 'label'),
    summary: fieldPath('capabilities', 'citizen_data_retention', 'summary'),
    basisPublic: fieldPath('capabilities', 'citizen_data_retention', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'citizen_data_retention', 'basisPrivate'),
  },
  bfsg_electronic_booking: {
    label: fieldPath('capabilities', 'bfsg_electronic_booking', 'label'),
    summary: fieldPath('capabilities', 'bfsg_electronic_booking', 'summary'),
    basisPublic: fieldPath('capabilities', 'bfsg_electronic_booking', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'bfsg_electronic_booking', 'basisPrivate'),
  },
  external_map_tiles: {
    label: fieldPath('capabilities', 'external_map_tiles', 'label'),
    summary: fieldPath('capabilities', 'external_map_tiles', 'summary'),
    basisPublic: fieldPath('capabilities', 'external_map_tiles', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'external_map_tiles', 'basisPrivate'),
  },
  third_party_geolocation: {
    label: fieldPath('capabilities', 'third_party_geolocation', 'label'),
    summary: fieldPath('capabilities', 'third_party_geolocation', 'summary'),
    basisPublic: fieldPath('capabilities', 'third_party_geolocation', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'third_party_geolocation', 'basisPrivate'),
  },
  live_telemetry_feed: {
    label: fieldPath('capabilities', 'live_telemetry_feed', 'label'),
    summary: fieldPath('capabilities', 'live_telemetry_feed', 'summary'),
    basisPublic: fieldPath('capabilities', 'live_telemetry_feed', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'live_telemetry_feed', 'basisPrivate'),
  },
  editorial_press_mstv: {
    label: fieldPath('capabilities', 'editorial_press_mstv', 'label'),
    summary: fieldPath('capabilities', 'editorial_press_mstv', 'summary'),
    basisPublic: fieldPath('capabilities', 'editorial_press_mstv', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'editorial_press_mstv', 'basisPrivate'),
  },
  employee_contact_directory: {
    label: fieldPath('capabilities', 'employee_contact_directory', 'label'),
    summary: fieldPath('capabilities', 'employee_contact_directory', 'summary'),
    basisPublic: fieldPath('capabilities', 'employee_contact_directory', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'employee_contact_directory', 'basisPrivate'),
  },
  external_media_load: {
    label: fieldPath('capabilities', 'external_media_load', 'label'),
    summary: fieldPath('capabilities', 'external_media_load', 'summary'),
    basisPublic: fieldPath('capabilities', 'external_media_load', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'external_media_load', 'basisPrivate'),
  },
  external_links_notice: {
    label: fieldPath('capabilities', 'external_links_notice', 'label'),
    summary: fieldPath('capabilities', 'external_links_notice', 'summary'),
    basisPublic: fieldPath('capabilities', 'external_links_notice', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'external_links_notice', 'basisPrivate'),
  },
  open_data_attribution: {
    label: fieldPath('capabilities', 'open_data_attribution', 'label'),
    summary: fieldPath('capabilities', 'open_data_attribution', 'summary'),
    basisPublic: fieldPath('capabilities', 'open_data_attribution', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'open_data_attribution', 'basisPrivate'),
  },
  public_officials_directory: {
    label: fieldPath('capabilities', 'public_officials_directory', 'label'),
    summary: fieldPath('capabilities', 'public_officials_directory', 'summary'),
    basisPublic: fieldPath('capabilities', 'public_officials_directory', 'basisPublic'),
    basisPrivate: fieldPath('capabilities', 'public_officials_directory', 'basisPrivate'),
  },
} as const satisfies Record<ComponentLegalRequirementId, CapabilityKeySet>;

export {
  ACCESSIBILITY_COUNTRY_KEYS,
  ACCESSIBILITY_STATUS_LOWER_KEYS,
  COOKIE_POLICY_COUNTRY_KEYS,
  LEGAL_NOTICE_COUNTRY_KEYS,
  PRIVACY_CONSENT_LAW_KEYS,
  TERMS_COUNTRY_KEYS,
} from '../documents/document-message-keys';
