import { validationError, type ValidationAppError } from '@lib/errors';
import { err, ok, type AppResult } from '@lib/result';
import { isValidUrl, trimToNull } from '@lib/utils';

import { LEGAL_ERROR_CODES, LEGAL_VALIDATION_CODES as CODES } from '../errors/legal-errors';

import { toLegalProfileId } from './ids';
import { DEFAULT_BUNDESLAND } from './jurisdiction';
import {
  isValidIsoDate,
  LEGAL_FIELD_LIMITS,
  resolveDefaultLegalForm,
  type BuildDefaultLegalProfileOptions,
  type CustomProcessor,
  type LegalProfile,
  type LegalProfileDraft,
  type LegalProfileFields,
  type WebsiteLegalSeedHints,
} from './legal-profile-types';
import { collectPreNormalizationErrors } from './legal-profile-validators';

export {
  isValidIsoDate,
  LEGAL_FIELD_LIMITS,
  resolveDefaultLegalForm,
  type BuildDefaultLegalProfileOptions,
  type CustomProcessor,
  type LegalProfile,
  type LegalProfileDraft,
  type LegalProfileFields,
  type WebsiteLegalSeedHints,
};

export const DEFAULT_LEGAL_PROFILE_ID = toLegalProfileId('00000000-0000-4000-8000-000000000000');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function buildDefaultLegalProfile({
  websiteId,
  tenantId,
  hints,
  fallbackId,
  updatedAt,
}: BuildDefaultLegalProfileOptions): LegalProfile {
  const country = hints.country ?? 'DE';
  const entityKind = hints.entityKind ?? 'public_body';
  return {
    id: fallbackId,
    websiteId,
    tenantId,
    organizationName: hints.websiteName.trim().slice(0, LEGAL_FIELD_LIMITS.organizationMax),
    legalForm: resolveDefaultLegalForm(country, entityKind),
    streetAddress: '',
    postalCode: '',
    city: '',
    country,
    bundesland: hints.bundesland ?? DEFAULT_BUNDESLAND,
    entityKind,
    representatives: '',
    email: '',
    phone: '',
    fax: null,
    websiteUrl: null,
    registerCourt: null,
    registerNumber: null,
    vatId: null,
    supervisoryAuthorityOverride: null,
    contentResponsibleName: null,
    contentResponsibleAddress: null,
    dpoName: null,
    dpoEmail: null,
    dpoPhone: null,
    dpoAddress: null,
    accessibilityStatus: 'partially_compliant',
    accessibilityMethod: 'self_assessment',
    accessibilityStatementDate: null,
    accessibilityReviewDate: null,
    nonAccessibleItems: null,
    accessibilityFeedbackName: null,
    accessibilityFeedbackEmail: null,
    accessibilityFeedbackPhone: null,
    accessibilityFeedbackAddress: null,
    accessibilityFeedbackUrl: null,
    externalMapsEnabled: false,
    analyticsEnabled: false,
    analyticsProvider: null,
    sessionReplayEnabled: false,
    marketingPixelsEnabled: false,
    customProcessors: [],
    updatedAt,
  };
}

interface ValidatedKeyFields {
  readonly org: string;
  readonly email: string;
  readonly dpoEmail: string | null;
  readonly feedbackEmail: string | null;
  readonly websiteUrl: string | null;
  readonly feedbackUrl: string | null;
  readonly statementDate: string | null;
  readonly reviewDate: string | null;
}

function extractKeyFields(raw: LegalProfileFields): ValidatedKeyFields {
  return {
    org: raw.organizationName.trim(),
    email: raw.email.trim(),
    dpoEmail: trimToNull(raw.dpoEmail),
    feedbackEmail: trimToNull(raw.accessibilityFeedbackEmail),
    websiteUrl: trimToNull(raw.websiteUrl),
    feedbackUrl: trimToNull(raw.accessibilityFeedbackUrl),
    statementDate: trimToNull(raw.accessibilityStatementDate),
    reviewDate: trimToNull(raw.accessibilityReviewDate),
  };
}

function collectContactErrors(keys: ValidatedKeyFields): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  if (keys.org.length === 0) {
    errors['organizationName'] = [CODES.organizationRequired];
  }
  if (keys.email.length > 0 && !EMAIL_PATTERN.test(keys.email)) {
    errors['email'] = [CODES.emailInvalid];
  }
  if (keys.dpoEmail !== null && !EMAIL_PATTERN.test(keys.dpoEmail)) {
    errors['dpoEmail'] = [CODES.emailInvalid];
  }
  if (keys.feedbackEmail !== null && !EMAIL_PATTERN.test(keys.feedbackEmail)) {
    errors['accessibilityFeedbackEmail'] = [CODES.emailInvalid];
  }
  return errors;
}

function collectUrlAndDateErrors(keys: ValidatedKeyFields): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  if (keys.websiteUrl !== null && !isValidUrl(keys.websiteUrl)) {
    errors['websiteUrl'] = [CODES.urlInvalid];
  }
  if (keys.feedbackUrl !== null && !isValidUrl(keys.feedbackUrl)) {
    errors['accessibilityFeedbackUrl'] = [CODES.urlInvalid];
  }
  if (keys.statementDate !== null && !isValidIsoDate(keys.statementDate)) {
    errors['accessibilityStatementDate'] = [CODES.dateInvalid];
  }
  if (keys.reviewDate !== null && !isValidIsoDate(keys.reviewDate)) {
    errors['accessibilityReviewDate'] = [CODES.dateInvalid];
  }
  return errors;
}

function validateKeyFields(raw: LegalProfileFields): {
  readonly keys: ValidatedKeyFields;
  readonly errors: Readonly<Record<string, string[]>>;
} {
  const keys = extractKeyFields(raw);
  const preErrors = collectPreNormalizationErrors(raw, LEGAL_ERROR_CODES.invalidInput);
  const errors: Record<string, string[]> = {
    ...collectContactErrors(keys),
    ...collectUrlAndDateErrors(keys),
    ...preErrors,
  };
  return { keys, errors };
}

function resolveUniqueProcessorId(rawId: string, name: string, seenIds: Set<string>): string {
  const baseId = rawId.trim() || name.slice(0, LEGAL_FIELD_LIMITS.processorIdMax);
  let candidate = baseId;
  let suffix = 2;
  while (seenIds.has(candidate)) {
    const suffixTag = `-${suffix}`;
    const prefixLength = Math.max(1, LEGAL_FIELD_LIMITS.processorIdMax - suffixTag.length);
    candidate = `${baseId.slice(0, prefixLength)}${suffixTag}`;
    suffix += 1;
  }
  seenIds.add(candidate);
  return candidate;
}

function sanitizeCustomProcessors(
  processors: readonly CustomProcessor[],
): readonly CustomProcessor[] {
  const sanitized: CustomProcessor[] = [];
  const seenIds = new Set<string>();
  for (const entry of processors) {
    const name = entry.name.trim();
    if (name.length === 0) {
      continue;
    }
    const id = resolveUniqueProcessorId(entry.id, name, seenIds);
    sanitized.push({
      id,
      name,
      purpose: entry.purpose.trim(),
      country: entry.country.trim(),
      legalBasis: entry.legalBasis.trim(),
      safeguards: entry.safeguards.trim(),
    });
  }
  return sanitized;
}

function sanitizeDraft(raw: LegalProfileFields, keys: ValidatedKeyFields): LegalProfileDraft {
  return {
    organizationName: keys.org,
    legalForm: raw.legalForm.trim(),
    streetAddress: raw.streetAddress.trim(),
    postalCode: raw.postalCode.trim(),
    city: raw.city.trim(),
    country: raw.country,
    bundesland: raw.bundesland,
    entityKind: raw.entityKind,
    representatives: raw.representatives.trim(),
    email: keys.email,
    phone: raw.phone.trim(),
    fax: trimToNull(raw.fax),
    websiteUrl: keys.websiteUrl,
    registerCourt: trimToNull(raw.registerCourt),
    registerNumber: trimToNull(raw.registerNumber),
    vatId: trimToNull(raw.vatId),
    supervisoryAuthorityOverride: trimToNull(raw.supervisoryAuthorityOverride),
    contentResponsibleName: trimToNull(raw.contentResponsibleName),
    contentResponsibleAddress: trimToNull(raw.contentResponsibleAddress),
    dpoName: trimToNull(raw.dpoName),
    dpoEmail: keys.dpoEmail,
    dpoPhone: trimToNull(raw.dpoPhone),
    dpoAddress: trimToNull(raw.dpoAddress),
    accessibilityStatus: raw.accessibilityStatus,
    accessibilityMethod: raw.accessibilityMethod,
    accessibilityStatementDate: keys.statementDate,
    accessibilityReviewDate: keys.reviewDate,
    nonAccessibleItems: trimToNull(raw.nonAccessibleItems),
    accessibilityFeedbackName: trimToNull(raw.accessibilityFeedbackName),
    accessibilityFeedbackEmail: keys.feedbackEmail,
    accessibilityFeedbackPhone: trimToNull(raw.accessibilityFeedbackPhone),
    accessibilityFeedbackAddress: trimToNull(raw.accessibilityFeedbackAddress),
    accessibilityFeedbackUrl: keys.feedbackUrl,
    externalMapsEnabled: raw.externalMapsEnabled,
    analyticsEnabled: raw.analyticsEnabled,
    analyticsProvider: trimToNull(raw.analyticsProvider),
    sessionReplayEnabled: raw.sessionReplayEnabled,
    marketingPixelsEnabled: raw.marketingPixelsEnabled,
    customProcessors: sanitizeCustomProcessors(raw.customProcessors),
  };
}

export function validateLegalProfileDraft(
  raw: LegalProfileFields,
): AppResult<LegalProfileDraft, ValidationAppError> {
  const { keys, errors } = validateKeyFields(raw);

  if (Object.keys(errors).length > 0) {
    return err(
      validationError(LEGAL_ERROR_CODES.invalidInput, 'Check the legal profile settings.', errors),
    );
  }

  return ok(sanitizeDraft(raw, keys));
}
