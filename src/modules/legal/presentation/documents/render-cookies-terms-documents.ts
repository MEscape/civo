import type { ComponentLegalRequirementId } from '@modules/component-platform';

import {
  CONSENT_CATEGORY_MESSAGE_KEYS,
  CONSENT_DEFAULT_PROVIDER_KEYS,
  COOKIE_POLICY_COUNTRY_KEYS,
  TERMS_COUNTRY_KEYS,
} from '../messages/message-keys';

import { numberDocumentSections } from './document-formatting';

import type { ComposedLegalDocument, ComposedLegalSection } from './legal-document-types';
import type { LegalDocumentContext } from '../../application/contracts/legal-views';
import type { LegalTranslator } from '../translation/translator';

export function renderCookiePolicyDocument(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
): ComposedLegalDocument {
  const { consentConfig } = ctx.obligations;
  const countryKeys = COOKIE_POLICY_COUNTRY_KEYS[ctx.profile.country];
  const withdrawalLaw = t(countryKeys.withdrawalLaw);
  const optionalCategories = consentConfig.categories.filter(
    (category) => !category.required && category.enabled,
  );

  const optionalParagraphs =
    optionalCategories.length > 0
      ? optionalCategories.map((cat) =>
          t('documents.cookiePolicy.optional.categoryEntry', {
            category: t(CONSENT_CATEGORY_MESSAGE_KEYS[cat.key]),
            providers:
              cat.providers.length > 0
                ? cat.providers.join(', ')
                : t(CONSENT_DEFAULT_PROVIDER_KEYS[cat.key]),
            law: withdrawalLaw,
          }),
        )
      : [t('documents.cookiePolicy.optional.noneActive')];

  return {
    kind: 'cookie-policy',
    title: t('documents.cookiePolicy.title', { organization: ctx.profile.organizationName }),
    summary: t(countryKeys.summary),
    scopeLabel: t(countryKeys.scopeLabel, {
      hash: consentConfig.consentVersionHash,
    }),
    sections: numberDocumentSections([
      {
        id: 'tdddg-overview',
        heading: t(countryKeys.frameworkHeading),
        paragraphs: [
          t(countryKeys.frameworkOverview),
          t('documents.cookiePolicy.framework.darkPatterns'),
        ],
      },
      {
        id: 'essential-cookies',
        heading: t(countryKeys.essentialHeading),
        paragraphs: [
          t('documents.cookiePolicy.essential.consentStorage', {
            hash: consentConfig.consentVersionHash,
          }),
          t('documents.cookiePolicy.essential.sessionAndLocale', {
            law: t(countryKeys.essentialLaw),
          }),
          t('documents.cookiePolicy.essential.withdrawal', {
            law: withdrawalLaw,
          }),
        ],
      },
      {
        id: 'optional-categories',
        heading: t(countryKeys.optionalHeading),
        paragraphs: optionalParagraphs,
      },
    ]),
  };
}

function hasCapability(
  ctx: LegalDocumentContext,
  capability: ComponentLegalRequirementId,
): boolean {
  return ctx.obligations.activeCapabilities.some((item) => item.capability === capability);
}

export function renderTermsDocument(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
): ComposedLegalDocument {
  const { organizationName, entityKind, country } = ctx.profile;
  const countryKeys = TERMS_COUNTRY_KEYS[country];
  const sections: ComposedLegalSection[] = [
    {
      id: 'scope',
      heading: t('documents.terms.scope.heading'),
      paragraphs: [
        entityKind === 'public_body'
          ? t('documents.terms.scope.publicBody', { organization: organizationName })
          : t(countryKeys.privateOrg, { organization: organizationName }),
      ],
    },
  ];

  if (hasCapability(ctx, 'citizen_booking_form')) {
    sections.push({
      id: 'booking-terms',
      heading: t('documents.terms.booking.heading'),
      paragraphs: [t('documents.terms.booking.body')],
    });
  }

  if (hasCapability(ctx, 'open_data_attribution')) {
    sections.push({
      id: 'open-data',
      heading: t('documents.terms.openData.heading'),
      paragraphs: [t('documents.terms.openData.body')],
    });
  }

  sections.push({
    id: 'availability',
    heading: t('documents.terms.availability.heading'),
    paragraphs: [t('documents.terms.availability.body')],
  });

  return {
    kind: 'terms',
    title: t('documents.terms.title', { organization: organizationName }),
    summary: t('documents.terms.summary'),
    scopeLabel:
      entityKind === 'public_body' ? t('documents.terms.scopePublic') : t(countryKeys.scopePrivate),
    sections: numberDocumentSections(sections),
  };
}
