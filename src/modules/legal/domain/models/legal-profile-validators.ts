import { LEGAL_VALIDATION_CODES as CODES } from '../errors/legal-errors';

import {
  isAccessibilityMethod,
  isAccessibilityStatus,
  isBundeslandCode,
  isJurisdictionCountry,
  isLegalEntityKind,
} from './jurisdiction';
import {
  LEGAL_FIELD_LIMITS,
  type CustomProcessor,
  type LegalProfileFields,
} from './legal-profile-types';

type LengthEntry = readonly [keyof LegalProfileFields, string | null | undefined, number];

function collectRawFieldLengthErrors(raw: LegalProfileFields): Record<string, string[]> {
  const entries: readonly LengthEntry[] = [
    ['organizationName', raw.organizationName, LEGAL_FIELD_LIMITS.organizationMax],
    ['legalForm', raw.legalForm, LEGAL_FIELD_LIMITS.legalFormMax],
    ['streetAddress', raw.streetAddress, LEGAL_FIELD_LIMITS.streetMax],
    ['postalCode', raw.postalCode, LEGAL_FIELD_LIMITS.postalCodeMax],
    ['city', raw.city, LEGAL_FIELD_LIMITS.cityMax],
    ['representatives', raw.representatives, LEGAL_FIELD_LIMITS.representativesMax],
    ['email', raw.email, LEGAL_FIELD_LIMITS.emailMax],
    ['phone', raw.phone, LEGAL_FIELD_LIMITS.phoneMax],
    ['fax', raw.fax, LEGAL_FIELD_LIMITS.phoneMax],
    ['websiteUrl', raw.websiteUrl, LEGAL_FIELD_LIMITS.urlMax],
    ['registerCourt', raw.registerCourt, LEGAL_FIELD_LIMITS.registerCourtMax],
    ['registerNumber', raw.registerNumber, LEGAL_FIELD_LIMITS.registerNumberMax],
    ['vatId', raw.vatId, LEGAL_FIELD_LIMITS.vatIdMax],
    [
      'supervisoryAuthorityOverride',
      raw.supervisoryAuthorityOverride,
      LEGAL_FIELD_LIMITS.authorityOverrideMax,
    ],
    ['contentResponsibleName', raw.contentResponsibleName, LEGAL_FIELD_LIMITS.personNameMax],
    ['contentResponsibleAddress', raw.contentResponsibleAddress, LEGAL_FIELD_LIMITS.addressMax],
    ['dpoName', raw.dpoName, LEGAL_FIELD_LIMITS.personNameMax],
    ['dpoEmail', raw.dpoEmail, LEGAL_FIELD_LIMITS.emailMax],
    ['dpoPhone', raw.dpoPhone, LEGAL_FIELD_LIMITS.phoneMax],
    ['dpoAddress', raw.dpoAddress, LEGAL_FIELD_LIMITS.addressMax],
    ['nonAccessibleItems', raw.nonAccessibleItems, LEGAL_FIELD_LIMITS.nonAccessibleMax],
    ['accessibilityFeedbackName', raw.accessibilityFeedbackName, LEGAL_FIELD_LIMITS.personNameMax],
    ['accessibilityFeedbackEmail', raw.accessibilityFeedbackEmail, LEGAL_FIELD_LIMITS.emailMax],
    ['accessibilityFeedbackPhone', raw.accessibilityFeedbackPhone, LEGAL_FIELD_LIMITS.phoneMax],
    [
      'accessibilityFeedbackAddress',
      raw.accessibilityFeedbackAddress,
      LEGAL_FIELD_LIMITS.addressMax,
    ],
    ['accessibilityFeedbackUrl', raw.accessibilityFeedbackUrl, LEGAL_FIELD_LIMITS.urlMax],
    ['analyticsProvider', raw.analyticsProvider, LEGAL_FIELD_LIMITS.providerMax],
  ];

  const errors: Record<string, string[]> = {};
  for (const [key, value, max] of entries) {
    if (typeof value === 'string' && value.trim().length > max) {
      errors[key] = [CODES.valueTooLong];
    }
  }
  return errors;
}

function collectEnumErrors(raw: LegalProfileFields, invalidCode: string): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  if (!isJurisdictionCountry(raw.country)) {
    errors['country'] = [invalidCode];
  }
  if (!isBundeslandCode(raw.bundesland)) {
    errors['bundesland'] = [invalidCode];
  }
  if (!isLegalEntityKind(raw.entityKind)) {
    errors['entityKind'] = [invalidCode];
  }
  if (!isAccessibilityStatus(raw.accessibilityStatus)) {
    errors['accessibilityStatus'] = [invalidCode];
  }
  if (!isAccessibilityMethod(raw.accessibilityMethod)) {
    errors['accessibilityMethod'] = [invalidCode];
  }
  return errors;
}

function hasOversizedProcessorField(entry: CustomProcessor): boolean {
  return (
    entry.id.trim().length > LEGAL_FIELD_LIMITS.processorIdMax ||
    entry.name.trim().length > LEGAL_FIELD_LIMITS.providerMax ||
    entry.purpose.trim().length > LEGAL_FIELD_LIMITS.processorPurposeMax ||
    entry.country.trim().length > LEGAL_FIELD_LIMITS.processorCountryMax ||
    entry.legalBasis.trim().length > LEGAL_FIELD_LIMITS.processorBasisMax ||
    entry.safeguards.trim().length > LEGAL_FIELD_LIMITS.processorBasisMax
  );
}

/** Validates raw lengths, enums, and processor limits before normalization so invalid values are never clipped. */
export function collectPreNormalizationErrors(
  raw: LegalProfileFields,
  invalidCode: string,
): Record<string, string[]> {
  const errors: Record<string, string[]> = {
    ...collectRawFieldLengthErrors(raw),
    ...collectEnumErrors(raw, invalidCode),
  };
  if (raw.customProcessors.length > LEGAL_FIELD_LIMITS.maxProcessors) {
    errors['customProcessors'] = [CODES.processorInvalid];
    return errors;
  }
  if (raw.customProcessors.some(hasOversizedProcessorField)) {
    errors['customProcessors'] = [CODES.valueTooLong];
  }
  return errors;
}
