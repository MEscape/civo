import type { TenantId } from '@modules/auth';

import type { LegalProfileId, WebsiteId } from './ids';
import type {
  AccessibilityMethod,
  AccessibilityStatus,
  BundeslandCode,
  JurisdictionCountry,
  LegalEntityKind,
} from './jurisdiction';

export const LEGAL_FIELD_LIMITS = {
  organizationMax: 200,
  legalFormMax: 160,
  streetMax: 200,
  postalCodeMax: 32,
  cityMax: 120,
  representativesMax: 300,
  emailMax: 200,
  phoneMax: 80,
  urlMax: 500,
  registerCourtMax: 160,
  registerNumberMax: 120,
  vatIdMax: 64,
  authorityOverrideMax: 400,
  personNameMax: 200,
  addressMax: 300,
  isoDateLength: 10,
  nonAccessibleMax: 4000,
  providerMax: 160,
  maxProcessors: 25,
  processorIdMax: 64,
  processorPurposeMax: 300,
  processorCountryMax: 120,
  processorBasisMax: 200,
} as const;

export interface CustomProcessor {
  readonly id: string;
  readonly name: string;
  readonly purpose: string;
  readonly country: string;
  readonly legalBasis: string;
  readonly safeguards: string;
}

export interface LegalProfileFields {
  readonly organizationName: string;
  readonly legalForm: string;
  readonly streetAddress: string;
  readonly postalCode: string;
  readonly city: string;
  readonly country: JurisdictionCountry;
  readonly bundesland: BundeslandCode;
  readonly entityKind: LegalEntityKind;
  readonly representatives: string;
  readonly email: string;
  readonly phone: string;
  readonly fax: string | null;
  readonly websiteUrl: string | null;
  readonly registerCourt: string | null;
  readonly registerNumber: string | null;
  readonly vatId: string | null;
  readonly supervisoryAuthorityOverride: string | null;
  readonly contentResponsibleName: string | null;
  readonly contentResponsibleAddress: string | null;
  readonly dpoName: string | null;
  readonly dpoEmail: string | null;
  readonly dpoPhone: string | null;
  readonly dpoAddress: string | null;
  readonly accessibilityStatus: AccessibilityStatus;
  readonly accessibilityMethod: AccessibilityMethod;
  readonly accessibilityStatementDate: string | null;
  readonly accessibilityReviewDate: string | null;
  readonly nonAccessibleItems: string | null;
  readonly accessibilityFeedbackName: string | null;
  readonly accessibilityFeedbackEmail: string | null;
  readonly accessibilityFeedbackPhone: string | null;
  readonly accessibilityFeedbackAddress: string | null;
  readonly accessibilityFeedbackUrl: string | null;
  readonly externalMapsEnabled: boolean;
  readonly analyticsEnabled: boolean;
  readonly analyticsProvider: string | null;
  readonly sessionReplayEnabled: boolean;
  readonly marketingPixelsEnabled: boolean;
  readonly customProcessors: readonly CustomProcessor[];
}

export interface LegalProfile extends LegalProfileFields {
  readonly id: LegalProfileId;
  readonly websiteId: WebsiteId;
  readonly tenantId: TenantId;
  readonly updatedAt: Date;
}

export type LegalProfileDraft = LegalProfileFields;

export interface WebsiteLegalSeedHints {
  readonly websiteName: string;
  readonly country?: JurisdictionCountry;
  readonly bundesland?: BundeslandCode;
  readonly entityKind?: LegalEntityKind;
}

export interface BuildDefaultLegalProfileOptions {
  readonly websiteId: WebsiteId;
  readonly tenantId: TenantId;
  readonly hints: WebsiteLegalSeedHints;
  readonly fallbackId: LegalProfileId;
  readonly updatedAt: Date;
}

const ISO_DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

/** Checks both YYYY-MM-DD syntax and real Gregorian calendar existence. */
export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_FORMAT.test(value)) {
    return false;
  }
  const [yearPart, monthPart, dayPart] = value.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
  );
}

/** Resolves default statutory legal form for newly provisioned legal profiles. */
export function resolveDefaultLegalForm(
  _country: JurisdictionCountry,
  entityKind: LegalEntityKind,
): string {
  return entityKind === 'private_organization' ? 'GmbH' : 'Körperschaft des öffentlichen Rechts';
}
