import type { ComponentLegalRequirementId } from '@modules/component-platform';

import {
  arrayOf,
  isBoolean,
  isInteger,
  isString,
  nullable,
  objectOf,
  oneOf,
  type Guard,
} from '@lib/utils';

import { THIRD_COUNTRY_TRANSFER_KINDS } from '../../domain/models/legal-requirement-catalog';
import {
  ACCESSIBILITY_METHODS,
  ACCESSIBILITY_STATUSES,
  BUNDESLAND_CODES,
  CONSENT_CATEGORY_KEYS,
  JURISDICTION_COUNTRIES,
  LEGAL_ENTITY_KINDS,
  type AuthorityContact,
} from '../contracts/legal-constraints';

import type { SnapshotLegal } from '../contracts/legal-snapshot';
import type {
  CustomProcessor,
  DerivedConsentCategoryConfig,
  DerivedConsentConfig,
  LegalDocumentCapabilityClause,
  LegalDocumentContext,
  LegalHostingDisclosure,
  LegalSessionDuration,
} from '../contracts/legal-views';

const isAuthorityContact = objectOf<AuthorityContact>({
  name: isString,
  shortName: isString,
  streetAddress: isString,
  phone: isString,
  email: isString,
  websiteUrl: isString,
});

const isCustomProcessor = objectOf<CustomProcessor>({
  id: isString,
  name: isString,
  purpose: isString,
  country: isString,
  legalBasis: isString,
  safeguards: isString,
});

const isLegalProfileFields = objectOf<LegalDocumentContext['profile']>({
  organizationName: isString,
  legalForm: isString,
  streetAddress: isString,
  postalCode: isString,
  city: isString,
  country: oneOf(JURISDICTION_COUNTRIES),
  bundesland: oneOf(BUNDESLAND_CODES),
  entityKind: oneOf(LEGAL_ENTITY_KINDS),
  representatives: isString,
  email: isString,
  phone: isString,
  fax: nullable(isString),
  websiteUrl: nullable(isString),
  registerCourt: nullable(isString),
  registerNumber: nullable(isString),
  vatId: nullable(isString),
  supervisoryAuthorityOverride: nullable(isString),
  contentResponsibleName: nullable(isString),
  contentResponsibleAddress: nullable(isString),
  dpoName: nullable(isString),
  dpoEmail: nullable(isString),
  dpoPhone: nullable(isString),
  dpoAddress: nullable(isString),
  accessibilityStatus: oneOf(ACCESSIBILITY_STATUSES),
  accessibilityMethod: oneOf(ACCESSIBILITY_METHODS),
  accessibilityStatementDate: nullable(isString),
  accessibilityReviewDate: nullable(isString),
  nonAccessibleItems: nullable(isString),
  accessibilityFeedbackName: nullable(isString),
  accessibilityFeedbackEmail: nullable(isString),
  accessibilityFeedbackPhone: nullable(isString),
  accessibilityFeedbackAddress: nullable(isString),
  accessibilityFeedbackUrl: nullable(isString),
  externalMapsEnabled: isBoolean,
  analyticsEnabled: isBoolean,
  analyticsProvider: nullable(isString),
  sessionReplayEnabled: isBoolean,
  marketingPixelsEnabled: isBoolean,
  customProcessors: arrayOf(isCustomProcessor),
});

const isHostingDisclosure = objectOf<LegalHostingDisclosure>({
  hostingProvider: isString,
  hostingRegion: isString,
  hostingCountry: isString,
  hostingSafeguards: isString,
  cdnProvider: isString,
  cdnRegion: isString,
  cdnSafeguards: isString,
  databaseProvider: isString,
  databaseRegion: isString,
  storageProvider: isString,
  storageRegion: isString,
  redisProvider: isString,
  redisRegion: isString,
  mailProviderName: isString,
  mailRegion: isString,
});

const isConsentCategory = objectOf<DerivedConsentCategoryConfig>({
  key: oneOf(CONSENT_CATEGORY_KEYS),
  required: isBoolean,
  enabled: isBoolean,
  providers: arrayOf(isString),
});

const isConsentConfig = objectOf<DerivedConsentConfig>({
  requiresConsentBanner: isBoolean,
  consentVersionHash: isString,
  categories: arrayOf(isConsentCategory),
});

const isProfileSummary = objectOf<SnapshotLegal['profileSummary']>({
  organizationName: isString,
  legalForm: isString,
  streetAddress: isString,
  postalCode: isString,
  city: isString,
  country: oneOf(JURISDICTION_COUNTRIES),
  bundesland: oneOf(BUNDESLAND_CODES),
  entityKind: oneOf(LEGAL_ENTITY_KINDS),
  email: isString,
  phone: isString,
  supervisoryAuthorityName: isString,
  supervisoryAuthorityUrl: isString,
  accessibilityEnforcementName: isString,
  accessibilityEnforcementUrl: isString,
});

const isJurisdiction = objectOf<LegalDocumentContext['jurisdiction']>({
  bundesland: nullable(oneOf(BUNDESLAND_CODES)),
  dataProtectionAct: nullable(isString),
  publicBodyLegalBasisSection: nullable(isString),
  accessibilityAct: nullable(isString),
});

const isAuthorities = objectOf<LegalDocumentContext['authorities']>({
  dataProtectionAuthority: isAuthorityContact,
  accessibilityEnforcementBody: isAuthorityContact,
  accessibilityConciliationBody: nullable(isAuthorityContact),
  bfsgMarketSurveillanceBody: nullable(isAuthorityContact),
  federalDataProtectionAuthority: nullable(isAuthorityContact),
  supervisoryNoteOverride: nullable(isString),
});

const isSessionDuration = objectOf<LegalSessionDuration>({
  unit: oneOf(['day', 'hour'] as const),
  count: isInteger,
});

const isRuntime = objectOf<LegalDocumentContext['runtime']>({
  auditRetentionDays: isInteger,
  bookingRetentionDays: isInteger,
  sessionDuration: isSessionDuration,
  infrastructure: nullable(isHostingDisclosure),
});

/**
 * Validates and restores a frozen, language-neutral legal snapshot stored as opaque JSON on a
 * published release. Returns `null` for legacy or damaged JSON shapes.
 */
export function restoreSnapshotLegal(
  stored: unknown,
  isCapability: Guard<ComponentLegalRequirementId>,
): SnapshotLegal | null {
  const isCapabilityClause = objectOf<LegalDocumentCapabilityClause>({
    capability: isCapability,
    thirdCountryTransferKind: nullable(oneOf(THIRD_COUNTRY_TRANSFER_KINDS)),
    pagePaths: arrayOf(isString),
  });

  const isObligations = objectOf<LegalDocumentContext['obligations']>({
    activeCapabilities: arrayOf(isCapabilityClause),
    requiresMstvEditorialLead: isBoolean,
    requiresBfsgDisclosure: isBoolean,
    requiresExternalMapDisclosure: isBoolean,
    consentConfig: isConsentConfig,
  });

  const isDocumentContext = objectOf<LegalDocumentContext>({
    profile: isLegalProfileFields,
    jurisdiction: isJurisdiction,
    authorities: isAuthorities,
    obligations: isObligations,
    runtime: isRuntime,
  });

  const isSnapshotLegal = objectOf<SnapshotLegal>({
    schemaVersion: (value): value is 1 => value === 1,
    profileSummary: isProfileSummary,
    activeCapabilities: arrayOf(isCapability),
    consentConfig: isConsentConfig,
    documentContext: isDocumentContext,
  });

  return isSnapshotLegal(stored) ? stored : null;
}

/** Validates whether an opaque stored release JSON payload conforms to `SnapshotLegal`. */
export function isValidStoredLegal(
  stored: unknown,
  isCapability: Guard<ComponentLegalRequirementId>,
): boolean {
  return restoreSnapshotLegal(stored, isCapability) !== null;
}
