import { z } from 'zod';

import { isValidUrl } from '@lib/utils';

import {
  ACCESSIBILITY_METHODS,
  ACCESSIBILITY_STATUSES,
  BUNDESLAND_CODES,
  JURISDICTION_COUNTRIES,
  LEGAL_ENTITY_KINDS,
  LEGAL_FIELD_LIMITS,
  LEGAL_VALIDATION_CODES as CODES,
  isValidIsoDate,
} from '../../application/contracts/legal-constraints';

import type { SaveLegalProfileInput } from '../../application/contracts/legal-inputs';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const asNullable = (schema: z.ZodType<string>) =>
  schema.nullable().transform((value) => (value === null || value.length === 0 ? null : value));

const trimmedText = (max: number) => z.string().trim().max(max, CODES.valueTooLong);
const optionalTrimmed = (max: number) => asNullable(trimmedText(max));

const formEmail = trimmedText(LEGAL_FIELD_LIMITS.emailMax).refine(
  (value) => value === '' || EMAIL_PATTERN.test(value),
  CODES.emailInvalid,
);

const formHttpUrl = trimmedText(LEGAL_FIELD_LIMITS.urlMax).refine(
  (value) => value === '' || isValidUrl(value),
  CODES.urlInvalid,
);

const formIsoDate = z
  .string()
  .trim()
  .refine((value) => value === '' || isValidIsoDate(value), CODES.dateInvalid);

const optionalEmail = asNullable(formEmail);
const optionalHttpUrl = asNullable(formHttpUrl);
const optionalIsoDate = asNullable(formIsoDate);

const customProcessorSchema = z.object({
  id: trimmedText(LEGAL_FIELD_LIMITS.processorIdMax),
  name: z
    .string()
    .trim()
    .min(1, CODES.processorInvalid)
    .max(LEGAL_FIELD_LIMITS.providerMax, CODES.valueTooLong),
  purpose: trimmedText(LEGAL_FIELD_LIMITS.processorPurposeMax),
  country: trimmedText(LEGAL_FIELD_LIMITS.processorCountryMax),
  legalBasis: trimmedText(LEGAL_FIELD_LIMITS.processorBasisMax),
  safeguards: trimmedText(LEGAL_FIELD_LIMITS.processorBasisMax),
});

const sharedProfileFields = {
  organizationName: z
    .string()
    .trim()
    .min(1, CODES.organizationRequired)
    .max(LEGAL_FIELD_LIMITS.organizationMax, CODES.valueTooLong),
  legalForm: trimmedText(LEGAL_FIELD_LIMITS.legalFormMax),
  streetAddress: trimmedText(LEGAL_FIELD_LIMITS.streetMax),
  postalCode: trimmedText(LEGAL_FIELD_LIMITS.postalCodeMax),
  city: trimmedText(LEGAL_FIELD_LIMITS.cityMax),
  country: z.enum(JURISDICTION_COUNTRIES),
  bundesland: z.enum(BUNDESLAND_CODES),
  entityKind: z.enum(LEGAL_ENTITY_KINDS),
  representatives: trimmedText(LEGAL_FIELD_LIMITS.representativesMax),
  email: formEmail,
  phone: trimmedText(LEGAL_FIELD_LIMITS.phoneMax),
  accessibilityStatus: z.enum(ACCESSIBILITY_STATUSES),
  accessibilityMethod: z.enum(ACCESSIBILITY_METHODS),
  externalMapsEnabled: z.boolean(),
  analyticsEnabled: z.boolean(),
  sessionReplayEnabled: z.boolean(),
  marketingPixelsEnabled: z.boolean(),
  customProcessors: z.array(customProcessorSchema).max(LEGAL_FIELD_LIMITS.maxProcessors),
};

export const legalProfileFormSchema = z.object({
  ...sharedProfileFields,
  fax: trimmedText(LEGAL_FIELD_LIMITS.phoneMax),
  websiteUrl: formHttpUrl,
  registerCourt: trimmedText(LEGAL_FIELD_LIMITS.registerCourtMax),
  registerNumber: trimmedText(LEGAL_FIELD_LIMITS.registerNumberMax),
  vatId: trimmedText(LEGAL_FIELD_LIMITS.vatIdMax),
  supervisoryAuthorityOverride: trimmedText(LEGAL_FIELD_LIMITS.authorityOverrideMax),
  contentResponsibleName: trimmedText(LEGAL_FIELD_LIMITS.personNameMax),
  contentResponsibleAddress: trimmedText(LEGAL_FIELD_LIMITS.addressMax),
  dpoName: trimmedText(LEGAL_FIELD_LIMITS.personNameMax),
  dpoEmail: formEmail,
  dpoPhone: trimmedText(LEGAL_FIELD_LIMITS.phoneMax),
  dpoAddress: trimmedText(LEGAL_FIELD_LIMITS.addressMax),
  accessibilityStatementDate: formIsoDate,
  accessibilityReviewDate: formIsoDate,
  nonAccessibleItems: trimmedText(LEGAL_FIELD_LIMITS.nonAccessibleMax),
  accessibilityFeedbackName: trimmedText(LEGAL_FIELD_LIMITS.personNameMax),
  accessibilityFeedbackEmail: formEmail,
  accessibilityFeedbackPhone: trimmedText(LEGAL_FIELD_LIMITS.phoneMax),
  accessibilityFeedbackAddress: trimmedText(LEGAL_FIELD_LIMITS.addressMax),
  accessibilityFeedbackUrl: formHttpUrl,
  analyticsProvider: trimmedText(LEGAL_FIELD_LIMITS.providerMax),
});

export type LegalProfileFormValues = z.infer<typeof legalProfileFormSchema>;

export const saveLegalProfileSchema: z.ZodType<SaveLegalProfileInput> = z.object({
  websiteId: z.string().trim().min(1, CODES.websiteIdInvalid),
  ...sharedProfileFields,
  fax: optionalTrimmed(LEGAL_FIELD_LIMITS.phoneMax),
  websiteUrl: optionalHttpUrl,
  registerCourt: optionalTrimmed(LEGAL_FIELD_LIMITS.registerCourtMax),
  registerNumber: optionalTrimmed(LEGAL_FIELD_LIMITS.registerNumberMax),
  vatId: optionalTrimmed(LEGAL_FIELD_LIMITS.vatIdMax),
  supervisoryAuthorityOverride: optionalTrimmed(LEGAL_FIELD_LIMITS.authorityOverrideMax),
  contentResponsibleName: optionalTrimmed(LEGAL_FIELD_LIMITS.personNameMax),
  contentResponsibleAddress: optionalTrimmed(LEGAL_FIELD_LIMITS.addressMax),
  dpoName: optionalTrimmed(LEGAL_FIELD_LIMITS.personNameMax),
  dpoEmail: optionalEmail,
  dpoPhone: optionalTrimmed(LEGAL_FIELD_LIMITS.phoneMax),
  dpoAddress: optionalTrimmed(LEGAL_FIELD_LIMITS.addressMax),
  accessibilityStatementDate: optionalIsoDate,
  accessibilityReviewDate: optionalIsoDate,
  nonAccessibleItems: optionalTrimmed(LEGAL_FIELD_LIMITS.nonAccessibleMax),
  accessibilityFeedbackName: optionalTrimmed(LEGAL_FIELD_LIMITS.personNameMax),
  accessibilityFeedbackEmail: optionalEmail,
  accessibilityFeedbackPhone: optionalTrimmed(LEGAL_FIELD_LIMITS.phoneMax),
  accessibilityFeedbackAddress: optionalTrimmed(LEGAL_FIELD_LIMITS.addressMax),
  accessibilityFeedbackUrl: optionalHttpUrl,
  analyticsProvider: optionalTrimmed(LEGAL_FIELD_LIMITS.providerMax),
});
