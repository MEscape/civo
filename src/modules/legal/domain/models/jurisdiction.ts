import { oneOf } from '@lib/utils';

export const JURISDICTION_COUNTRIES = ['DE'] as const;
export type JurisdictionCountry = (typeof JURISDICTION_COUNTRIES)[number];

export const DEFAULT_BUNDESLAND = 'DE-BY' as const;

export const BUNDESLAND_CODES = [
  'DE-BW',
  'DE-BY',
  'DE-BE',
  'DE-BB',
  'DE-HB',
  'DE-HH',
  'DE-HE',
  'DE-MV',
  'DE-NI',
  'DE-NW',
  'DE-RP',
  'DE-SL',
  'DE-SN',
  'DE-ST',
  'DE-SH',
  'DE-TH',
] as const;
export type BundeslandCode = (typeof BUNDESLAND_CODES)[number];

export const LEGAL_ENTITY_KINDS = ['public_body', 'private_organization'] as const;
export type LegalEntityKind = (typeof LEGAL_ENTITY_KINDS)[number];

export const ACCESSIBILITY_STATUSES = [
  'fully_compliant',
  'partially_compliant',
  'non_compliant',
] as const;
export type AccessibilityStatus = (typeof ACCESSIBILITY_STATUSES)[number];

export const ACCESSIBILITY_METHODS = [
  'self_assessment',
  'third_party_assessment',
  'bitv_test',
] as const;
export type AccessibilityMethod = (typeof ACCESSIBILITY_METHODS)[number];

export const LEGAL_DOCUMENT_KINDS = [
  'privacy',
  'legal-notice',
  'accessibility',
  'cookie-policy',
  'terms',
] as const;
export type LegalDocumentKind = (typeof LEGAL_DOCUMENT_KINDS)[number];

export const isJurisdictionCountry = oneOf(JURISDICTION_COUNTRIES);
export const isBundeslandCode = oneOf(BUNDESLAND_CODES);
export const isLegalEntityKind = oneOf(LEGAL_ENTITY_KINDS);
export const isAccessibilityStatus = oneOf(ACCESSIBILITY_STATUSES);
export const isAccessibilityMethod = oneOf(ACCESSIBILITY_METHODS);
export const isLegalDocumentKind = oneOf(LEGAL_DOCUMENT_KINDS);

export interface ApplicableJurisdictionLayers {
  readonly globalBaseline: true;
  readonly euFramework: boolean;
  readonly federalGermany: boolean;
  readonly bundesland: BundeslandCode;
}

/**
 * Resolves the active regulatory layers: Global (GDPR Art. 3 market-place & transparency baseline),
 * EU (GDPR, ePrivacy, DSA Art. 25, EU Web Accessibility Directive, Reg. 2024/3228 ODR repeal),
 * German Federal (DDG §§ 5-6, MStV § 18, TDDDG § 25, BDSG, BGG/BITV 2.0, BFSG/BFSGV, BGB/VSBG),
 * and German Bundesland-specific LDSG/DPA + Landes-BGG/BITV + enforcement body.
 */
export function resolveApplicableJurisdictionLayers(
  bundesland: BundeslandCode,
): ApplicableJurisdictionLayers {
  return {
    globalBaseline: true,
    euFramework: true,
    federalGermany: true,
    bundesland,
  };
}
