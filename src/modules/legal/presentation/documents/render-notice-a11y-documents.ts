import { trimToNull } from '@lib/utils';

import { COUNTRY_NAME_MESSAGE_KEYS, LEGAL_NOTICE_COUNTRY_KEYS } from '../messages/message-keys';

import {
  EMPTY_PLACEHOLDER,
  formatOptionalPart,
  formatPostalAddress,
  numberDocumentSections,
  orFallback,
} from './document-formatting';

import type { ComposedLegalDocument, ComposedLegalSection } from './legal-document-types';
import type { LegalDocumentContext } from '../../application/contracts/legal-views';
import type { LegalTranslator } from '../translation/translator';

function buildLegalNoticeRegisters(
  ctx: LegalDocumentContext,
  heading: string,
  t: LegalTranslator,
): ComposedLegalSection | null {
  const { profile } = ctx;
  const parts = [
    formatOptionalPart(profile.registerCourt, (value) =>
      t('documents.legalNotice.registers.court', { value }),
    ),
    formatOptionalPart(profile.registerNumber, (value) =>
      t('documents.legalNotice.registers.number', { value }),
    ),
    formatOptionalPart(profile.vatId, (value) =>
      t('documents.legalNotice.registers.vat', { value }),
    ),
    formatOptionalPart(profile.supervisoryAuthorityOverride, (value) =>
      t('documents.legalNotice.registers.supervisory', { value }),
    ),
  ].filter((part) => part.length > 0);

  return parts.length > 0
    ? { id: 'registers-tax', heading, paragraphs: [parts.join(' · ')] }
    : null;
}

function buildMstvSection(
  ctx: LegalDocumentContext,
  heading: string,
  t: LegalTranslator,
): ComposedLegalSection | null {
  const { profile } = ctx;
  const leadName = profile.contentResponsibleName?.trim() ?? '';
  if (!ctx.obligations.requiresMstvEditorialLead && leadName.length === 0) {
    return null;
  }

  const fallbackAddress = formatPostalAddress({
    streetAddress: profile.streetAddress,
    postalCode: profile.postalCode,
    city: profile.city,
  });
  const address = orFallback(
    profile.contentResponsibleAddress,
    orFallback(fallbackAddress, EMPTY_PLACEHOLDER),
  );

  return {
    id: 'mstv',
    heading,
    paragraphs: [
      leadName.length > 0
        ? t('documents.legalNotice.mstv.entry', { name: leadName, address })
        : t('documents.legalNotice.mstv.fallback'),
    ],
  };
}

function buildLegalNoticeProviderSection(
  ctx: LegalDocumentContext,
  heading: string,
  t: LegalTranslator,
): ComposedLegalSection {
  const { profile } = ctx;
  const legalForm = profile.legalForm.trim();
  const providerAddress = formatPostalAddress({
    streetAddress: profile.streetAddress,
    postalCode: profile.postalCode,
    city: profile.city,
    country: t(COUNTRY_NAME_MESSAGE_KEYS[profile.country]),
  });

  return {
    id: 'provider',
    heading,
    paragraphs: [
      legalForm.length > 0 ? `${profile.organizationName}, ${legalForm}` : profile.organizationName,
      ...(providerAddress.length > 0 ? [providerAddress] : []),
      t('documents.legalNotice.representative', {
        representatives: orFallback(profile.representatives, EMPTY_PLACEHOLDER),
      }),
    ],
  };
}

function buildLegalNoticeContactSection(
  ctx: LegalDocumentContext,
  heading: string,
  t: LegalTranslator,
): ComposedLegalSection {
  const { profile } = ctx;
  const fax = trimToNull(profile.fax);
  const faxPart = fax !== null ? t('documents.legalNotice.faxPart', { fax }) : '';
  const webUrl = trimToNull(profile.websiteUrl);

  return {
    id: 'contact',
    heading,
    paragraphs: [
      t('documents.legalNotice.contact', {
        email: orFallback(profile.email, EMPTY_PLACEHOLDER),
        phone: orFallback(profile.phone, EMPTY_PLACEHOLDER),
        faxPart,
      }),
      ...(webUrl !== null ? [t('documents.legalNotice.web', { url: webUrl })] : []),
    ],
  };
}

function buildLegalNoticeDisputeSection(
  ctx: LegalDocumentContext,
  keys: (typeof LEGAL_NOTICE_COUNTRY_KEYS)[keyof typeof LEGAL_NOTICE_COUNTRY_KEYS],
  t: LegalTranslator,
): ComposedLegalSection {
  const { entityKind } = ctx.profile;
  return {
    id: 'dispute-copyright',
    heading: t('documents.legalNotice.dispute.heading'),
    paragraphs: [
      t('documents.legalNotice.dispute.odr'),
      entityKind === 'public_body' ? t(keys.disputePublic) : t(keys.disputePrivate),
    ],
  };
}

export function renderLegalNoticeDocument(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
): ComposedLegalDocument {
  const { profile } = ctx;
  const keys = LEGAL_NOTICE_COUNTRY_KEYS[profile.country];
  const sections: ComposedLegalSection[] = [
    buildLegalNoticeProviderSection(ctx, t(keys.providerHeading), t),
    buildLegalNoticeContactSection(ctx, t(keys.contactHeading), t),
  ];

  const registers = buildLegalNoticeRegisters(ctx, t(keys.registerHeading), t);
  if (registers !== null) {
    sections.push(registers);
  }
  const mstv = buildMstvSection(ctx, t(keys.editorialHeading), t);
  if (mstv !== null) {
    sections.push(mstv);
  }
  sections.push(buildLegalNoticeDisputeSection(ctx, keys, t));

  return {
    kind: 'legal-notice',
    title: t('documents.legalNotice.title', { organization: profile.organizationName }),
    summary: t(keys.summary),
    scopeLabel: t(keys.scopeLabel),
    sections: numberDocumentSections(sections),
  };
}
