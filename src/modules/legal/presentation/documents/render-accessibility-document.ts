import {
  ACCESSIBILITY_COUNTRY_KEYS,
  ACCESSIBILITY_METHOD_MESSAGE_KEYS,
  ACCESSIBILITY_STATUS_LOWER_KEYS,
} from '../messages/message-keys';

import {
  formatOptionalCalendarDate,
  formatOptionalPart,
  numberDocumentSections,
  orFallback,
} from './document-formatting';

import type { ComposedLegalDocument, ComposedLegalSection } from './legal-document-types';
import type { LegalDocumentContext } from '../../application/contracts/legal-views';
import type { AppFormatters, LegalTranslator } from '../translation/translator';

function buildAccessibilityStatusSection(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
  format: AppFormatters,
): ComposedLegalSection {
  const { profile } = ctx;
  const countryKeys = ACCESSIBILITY_COUNTRY_KEYS[profile.country];
  const status = t(ACCESSIBILITY_STATUS_LOWER_KEYS[profile.accessibilityStatus]);
  const method = t(ACCESSIBILITY_METHOD_MESSAGE_KEYS[profile.accessibilityMethod]);
  const statementDatePart =
    profile.accessibilityStatementDate !== null
      ? t('documents.accessibility.status.statementDatePart', {
          date: formatOptionalCalendarDate(profile.accessibilityStatementDate, format),
        })
      : '';
  const reviewDatePart =
    profile.accessibilityReviewDate !== null
      ? t('documents.accessibility.status.reviewDatePart', {
          date: formatOptionalCalendarDate(profile.accessibilityReviewDate, format),
        })
      : '';

  return {
    id: 'status',
    heading: t('documents.accessibility.status.heading'),
    paragraphs: [
      ctx.jurisdiction.accessibilityAct !== null
        ? t(countryKeys.statementWithAct, {
            act: ctx.jurisdiction.accessibilityAct,
            status,
          })
        : t(countryKeys.statement, { status }),
      t('documents.accessibility.status.assessment', {
        method,
        statementDatePart,
        reviewDatePart,
      }),
    ],
  };
}

function buildAccessibilityFeedbackSection(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
): ComposedLegalSection {
  const { profile } = ctx;
  const feedbackName = orFallback(profile.accessibilityFeedbackName, profile.organizationName);
  const parts = [
    feedbackName,
    profile.accessibilityFeedbackAddress?.trim() ?? '',
    formatOptionalPart(profile.accessibilityFeedbackEmail, (value) =>
      t('documents.accessibility.feedback.emailPart', { value }),
    ),
    formatOptionalPart(profile.accessibilityFeedbackPhone, (value) =>
      t('documents.accessibility.feedback.phonePart', { value }),
    ),
    formatOptionalPart(profile.accessibilityFeedbackUrl, (value) =>
      t('documents.accessibility.feedback.urlPart', { value }),
    ),
  ].filter((part) => part.length > 0);

  return {
    id: 'feedback',
    heading: t('documents.accessibility.feedback.heading'),
    paragraphs: [parts.join(' · ')],
  };
}

/** Renders the jurisdiction-aware accessibility statement document. */
export function renderAccessibilityDocument(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
  format: AppFormatters,
): ComposedLegalDocument {
  const countryKeys = ACCESSIBILITY_COUNTRY_KEYS[ctx.profile.country];
  const enforcement = ctx.authorities.accessibilityEnforcementBody;
  const conciliation = ctx.authorities.accessibilityConciliationBody;
  const mlbf = ctx.authorities.bfsgMarketSurveillanceBody;
  const nonAccessible = orFallback(
    ctx.profile.nonAccessibleItems,
    t('documents.accessibility.barriers.defaultNotice'),
  );

  const enforcementParagraphs = [
    t('documents.accessibility.enforcement.enforcementBody', {
      name: enforcement.name,
      shortName: enforcement.shortName,
      address: enforcement.streetAddress,
      email: enforcement.email,
      url: enforcement.websiteUrl,
    }),
  ];

  if (conciliation !== null) {
    enforcementParagraphs.push(
      t('documents.accessibility.enforcement.conciliationBody', {
        name: conciliation.name,
        address: conciliation.streetAddress,
        email: conciliation.email,
        url: conciliation.websiteUrl,
      }),
    );
  }

  if (ctx.obligations.requiresBfsgDisclosure && mlbf !== null) {
    enforcementParagraphs.push(
      t('documents.accessibility.enforcement.bfsgAuthority', {
        name: mlbf.name,
        address: mlbf.streetAddress,
        email: mlbf.email,
      }),
    );
  }

  return {
    kind: 'accessibility',
    title: t('documents.accessibility.title', { organization: ctx.profile.organizationName }),
    summary: t(countryKeys.summary),
    scopeLabel: `${ctx.jurisdiction.accessibilityAct ?? t(countryKeys.defaultScopeAct)} · ${enforcement.shortName}`,
    sections: numberDocumentSections([
      buildAccessibilityStatusSection(ctx, t, format),
      {
        id: 'barriers',
        heading: t('documents.accessibility.barriers.heading'),
        paragraphs: [nonAccessible],
      },
      buildAccessibilityFeedbackSection(ctx, t),
      {
        id: 'enforcement',
        heading: t('documents.accessibility.enforcement.heading'),
        paragraphs: enforcementParagraphs,
      },
    ]),
  };
}
