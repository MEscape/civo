import { fieldPath } from '@lib/errors';

import type {
  AccessibilityStatus,
  JurisdictionCountry,
} from '../../application/contracts/legal-constraints';
import type { ValidLegalMessageKey } from '../messages/message-keys';

export const ACCESSIBILITY_STATUS_LOWER_KEYS = {
  fully_compliant: fieldPath('documents', 'accessibility', 'statusLabels', 'fully_compliant'),
  partially_compliant: fieldPath(
    'documents',
    'accessibility',
    'statusLabels',
    'partially_compliant',
  ),
  non_compliant: fieldPath('documents', 'accessibility', 'statusLabels', 'non_compliant'),
} as const satisfies Record<AccessibilityStatus, ValidLegalMessageKey>;

export const PRIVACY_CONSENT_LAW_KEYS = {
  DE: fieldPath('documents', 'privacy', 'optional', 'consentLaws', 'DE'),
} as const satisfies Record<JurisdictionCountry, ValidLegalMessageKey>;

interface LegalNoticeCountryKeySet {
  readonly scopeLabel: ValidLegalMessageKey;
  readonly summary: ValidLegalMessageKey;
  readonly providerHeading: ValidLegalMessageKey;
  readonly contactHeading: ValidLegalMessageKey;
  readonly registerHeading: ValidLegalMessageKey;
  readonly editorialHeading: ValidLegalMessageKey;
  readonly disputePublic: ValidLegalMessageKey;
  readonly disputePrivate: ValidLegalMessageKey;
}

function noticeCountryKeySet<const C extends JurisdictionCountry>(country: C) {
  return {
    scopeLabel: fieldPath('documents', 'legalNotice', 'countries', country, 'scopeLabel'),
    summary: fieldPath('documents', 'legalNotice', 'countries', country, 'summary'),
    providerHeading: fieldPath('documents', 'legalNotice', 'countries', country, 'providerHeading'),
    contactHeading: fieldPath('documents', 'legalNotice', 'countries', country, 'contactHeading'),
    registerHeading: fieldPath('documents', 'legalNotice', 'countries', country, 'registerHeading'),
    editorialHeading: fieldPath(
      'documents',
      'legalNotice',
      'countries',
      country,
      'editorialHeading',
    ),
    disputePublic: fieldPath('documents', 'legalNotice', 'countries', country, 'disputePublic'),
    disputePrivate: fieldPath('documents', 'legalNotice', 'countries', country, 'disputePrivate'),
  } as const;
}

export const LEGAL_NOTICE_COUNTRY_KEYS = {
  DE: noticeCountryKeySet('DE'),
} as const satisfies Record<JurisdictionCountry, LegalNoticeCountryKeySet>;

interface AccessibilityCountryKeySet {
  readonly summary: ValidLegalMessageKey;
  readonly defaultScopeAct: ValidLegalMessageKey;
  readonly statementWithAct: ValidLegalMessageKey;
  readonly statement: ValidLegalMessageKey;
}

function accessibilityCountryKeySet<const C extends JurisdictionCountry>(country: C) {
  return {
    summary: fieldPath('documents', 'accessibility', 'countries', country, 'summary'),
    defaultScopeAct: fieldPath(
      'documents',
      'accessibility',
      'countries',
      country,
      'defaultScopeAct',
    ),
    statementWithAct: fieldPath(
      'documents',
      'accessibility',
      'countries',
      country,
      'statementWithAct',
    ),
    statement: fieldPath('documents', 'accessibility', 'countries', country, 'statement'),
  } as const;
}

export const ACCESSIBILITY_COUNTRY_KEYS = {
  DE: accessibilityCountryKeySet('DE'),
} as const satisfies Record<JurisdictionCountry, AccessibilityCountryKeySet>;

interface CookiePolicyCountryKeySet {
  readonly scopeLabel: ValidLegalMessageKey;
  readonly summary: ValidLegalMessageKey;
  readonly frameworkHeading: ValidLegalMessageKey;
  readonly frameworkOverview: ValidLegalMessageKey;
  readonly essentialHeading: ValidLegalMessageKey;
  readonly essentialLaw: ValidLegalMessageKey;
  readonly withdrawalLaw: ValidLegalMessageKey;
  readonly optionalHeading: ValidLegalMessageKey;
}

function cookiePolicyCountryKeySet<const C extends JurisdictionCountry>(country: C) {
  return {
    scopeLabel: fieldPath('documents', 'cookiePolicy', 'countries', country, 'scopeLabel'),
    summary: fieldPath('documents', 'cookiePolicy', 'countries', country, 'summary'),
    frameworkHeading: fieldPath(
      'documents',
      'cookiePolicy',
      'countries',
      country,
      'frameworkHeading',
    ),
    frameworkOverview: fieldPath(
      'documents',
      'cookiePolicy',
      'countries',
      country,
      'frameworkOverview',
    ),
    essentialHeading: fieldPath(
      'documents',
      'cookiePolicy',
      'countries',
      country,
      'essentialHeading',
    ),
    essentialLaw: fieldPath('documents', 'cookiePolicy', 'countries', country, 'essentialLaw'),
    withdrawalLaw: fieldPath('documents', 'cookiePolicy', 'countries', country, 'withdrawalLaw'),
    optionalHeading: fieldPath(
      'documents',
      'cookiePolicy',
      'countries',
      country,
      'optionalHeading',
    ),
  } as const;
}

export const COOKIE_POLICY_COUNTRY_KEYS = {
  DE: cookiePolicyCountryKeySet('DE'),
} as const satisfies Record<JurisdictionCountry, CookiePolicyCountryKeySet>;

interface TermsCountryKeySet {
  readonly scopePrivate: ValidLegalMessageKey;
  readonly privateOrg: ValidLegalMessageKey;
}

function termsCountryKeySet<const C extends JurisdictionCountry>(country: C) {
  return {
    scopePrivate: fieldPath('documents', 'terms', 'countries', country, 'scopePrivate'),
    privateOrg: fieldPath('documents', 'terms', 'countries', country, 'privateOrg'),
  } as const;
}

export const TERMS_COUNTRY_KEYS = {
  DE: termsCountryKeySet('DE'),
} as const satisfies Record<JurisdictionCountry, TermsCountryKeySet>;
