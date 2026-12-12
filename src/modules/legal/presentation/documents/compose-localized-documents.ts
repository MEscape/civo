import type { Locale } from '@i18n';

import { getAppFormatters, getTranslations } from '@i18n/server';

import { renderAccessibilityDocument } from './render-accessibility-document';
import { renderCookiePolicyDocument, renderTermsDocument } from './render-cookies-terms-documents';
import { renderLegalNoticeDocument } from './render-notice-a11y-documents';
import { renderPrivacyDocument } from './render-privacy-document';

import type { ComposedLegalDocument } from './legal-document-types';
import type { LegalDocumentKind } from '../../application/contracts/legal-constraints';
import type { SnapshotLegal } from '../../application/contracts/legal-snapshot';
import type { LegalDocumentContext } from '../../application/contracts/legal-views';
import type { AppFormatters, LegalTranslator } from '../translation/translator';

interface LegalDocumentTranslatorDeps {
  readonly t: LegalTranslator;
  readonly format: AppFormatters;
}

/** Renders one statutory legal document for an explicit translator and formatter. */
export function renderLegalDocument(
  kind: LegalDocumentKind,
  context: LegalDocumentContext,
  { t, format }: LegalDocumentTranslatorDeps,
): ComposedLegalDocument {
  switch (kind) {
    case 'privacy':
      return renderPrivacyDocument(context, t, format);
    case 'legal-notice':
      return renderLegalNoticeDocument(context, t);
    case 'accessibility':
      return renderAccessibilityDocument(context, t, format);
    case 'cookie-policy':
      return renderCookiePolicyDocument(context, t);
    case 'terms':
      return renderTermsDocument(context, t);
  }
}

/** Renders all five statutory legal documents for live preview or multi-document display. */
export function renderAllLegalDocuments(
  context: LegalDocumentContext,
  t: LegalTranslator,
  format: AppFormatters,
): Readonly<Record<LegalDocumentKind, ComposedLegalDocument>> {
  return {
    privacy: renderPrivacyDocument(context, t, format),
    'legal-notice': renderLegalNoticeDocument(context, t),
    accessibility: renderAccessibilityDocument(context, t, format),
    'cookie-policy': renderCookiePolicyDocument(context, t),
    terms: renderTermsDocument(context, t),
  };
}

/** Renders a language-neutral `LegalDocumentContext` into one localized document in Server Components. */
export async function composeLocalizedLegalDocument(
  kind: LegalDocumentKind,
  context: LegalDocumentContext,
  locale: Locale,
): Promise<ComposedLegalDocument> {
  const [t, format] = await Promise.all([
    getTranslations({ locale, namespace: 'legal' }),
    getAppFormatters(),
  ]);
  return renderLegalDocument(kind, context, { t, format });
}

/** Renders one document from a frozen `WebsiteRelease` snapshot in the active request locale. */
export function composePublishedLegalDocument(
  snapshot: SnapshotLegal,
  kind: LegalDocumentKind,
  locale: Locale,
): Promise<ComposedLegalDocument> {
  return composeLocalizedLegalDocument(kind, snapshot.documentContext, locale);
}
