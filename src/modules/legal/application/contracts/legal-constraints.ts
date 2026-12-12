import { LEGAL_DOCUMENT_KINDS } from '../../domain/models/jurisdiction';

export { LEGAL_ERROR_CODES, LEGAL_VALIDATION_CODES } from '../../domain/errors/legal-errors';
export type { LegalErrorCode, LegalValidationCode } from '../../domain/errors/legal-errors';

export {
  ACCESSIBILITY_METHODS,
  ACCESSIBILITY_STATUSES,
  BUNDESLAND_CODES,
  JURISDICTION_COUNTRIES,
  LEGAL_DOCUMENT_KINDS,
  LEGAL_ENTITY_KINDS,
  isAccessibilityMethod,
  isAccessibilityStatus,
  isBundeslandCode,
  isJurisdictionCountry,
  isLegalDocumentKind,
  isLegalEntityKind,
} from '../../domain/models/jurisdiction';
export type {
  AccessibilityMethod,
  AccessibilityStatus,
  BundeslandCode,
  JurisdictionCountry,
  LegalDocumentKind,
  LegalEntityKind,
} from '../../domain/models/jurisdiction';

export {
  LEGAL_FIELD_LIMITS,
  isValidIsoDate,
  resolveDefaultLegalForm,
} from '../../domain/models/legal-profile';
export { getBundeslandAuthority } from '../../domain/models/bundesland-registry';
export type {
  AuthorityContact,
  BundeslandLegalFramework,
} from '../../domain/models/bundesland-registry';
export {
  REQUIRED_LEGAL_ACTION_SEVERITIES,
  type RequiredLegalActionCode,
  type RequiredLegalActionSeverity,
} from '../../domain/models/legal-required-actions';
export {
  THIRD_COUNTRY_TRANSFER_KINDS,
  type ThirdCountryTransferKind,
} from '../../domain/models/legal-requirement-catalog';
export {
  CONSENT_CATEGORY_KEYS,
  type ConsentCategoryKey,
} from '../../domain/models/legal-evaluation';

export const PLATFORM_LEGAL_DOCUMENT_KINDS = LEGAL_DOCUMENT_KINDS;
export type PlatformLegalKey = (typeof PLATFORM_LEGAL_DOCUMENT_KINDS)[number];
