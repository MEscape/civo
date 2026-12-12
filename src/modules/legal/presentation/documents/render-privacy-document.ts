import { isDefined, trimToNull } from '@lib/utils';

import { COUNTRY_NAME_MESSAGE_KEYS, PRIVACY_CONSENT_LAW_KEYS } from '../messages/message-keys';

import {
  EMPTY_PLACEHOLDER,
  formatOptionalPart,
  formatPostalAddress,
  numberDocumentSections,
  orFallback,
} from './document-formatting';
import {
  buildPrivacyComponentSection,
  buildPrivacyInfraSection,
  buildPrivacyOptionalSection,
  buildPrivacyRetentionSection,
} from './privacy-document-sections';

import type { ComposedLegalDocument, ComposedLegalSection } from './legal-document-types';
import type { AuthorityContact } from '../../application/contracts/legal-constraints';
import type { LegalDocumentContext } from '../../application/contracts/legal-views';
import type { AppFormatters, LegalTranslator } from '../translation/translator';

function buildControllerSection(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
): ComposedLegalSection {
  const { profile } = ctx;
  const legalForm = profile.legalForm.trim();
  const legalFormPart =
    legalForm.length > 0 ? t('documents.privacy.controller.legalFormPart', { legalForm }) : '';
  const joinedAddress = formatPostalAddress({
    streetAddress: profile.streetAddress,
    postalCode: profile.postalCode,
    city: profile.city,
  });
  const addressPart = joinedAddress.length > 0 ? `, ${joinedAddress}` : '';

  return {
    id: 'controller',
    heading: t('documents.privacy.controller.heading'),
    paragraphs: [
      t('documents.privacy.controller.addressLine', {
        organization: profile.organizationName,
        legalFormPart,
        addressPart,
      }),
      t('documents.privacy.controller.contactLine', {
        representatives: orFallback(profile.representatives, EMPTY_PLACEHOLDER),
        email: orFallback(profile.email, EMPTY_PLACEHOLDER),
        phone: orFallback(profile.phone, EMPTY_PLACEHOLDER),
      }),
    ],
  };
}

function buildDpoSection(ctx: LegalDocumentContext, t: LegalTranslator): ComposedLegalSection {
  const { profile } = ctx;
  const dpoName = orFallback(profile.dpoName, t('documents.privacy.dpo.defaultName'));
  const hasDpo = [trimToNull(profile.dpoName), trimToNull(profile.dpoEmail)].some(
    (value) => value !== null,
  );
  const addressPart = formatOptionalPart(profile.dpoAddress, (address) =>
    t('documents.privacy.dpo.addressPart', { address }),
  );
  const emailPart = formatOptionalPart(profile.dpoEmail, (email) =>
    t('documents.privacy.dpo.emailPart', { email }),
  );
  const phonePart = formatOptionalPart(profile.dpoPhone, (phone) =>
    t('documents.privacy.dpo.phonePart', { phone }),
  );

  return {
    id: 'dpo',
    heading: t('documents.privacy.dpo.heading'),
    paragraphs: [
      hasDpo
        ? t('documents.privacy.dpo.contactLine', {
            name: dpoName,
            addressPart,
            emailPart,
            phonePart,
          })
        : t('documents.privacy.dpo.fallback'),
    ],
  };
}

function resolveBasisParagraph(ctx: LegalDocumentContext, t: LegalTranslator): string {
  if (ctx.profile.entityKind !== 'public_body') {
    return t('documents.privacy.basis.privateOrg');
  }
  const section = ctx.jurisdiction.publicBodyLegalBasisSection;
  const citation =
    section !== null
      ? t('documents.privacy.basis.publicBodyLawCitation', { section })
      : t('documents.privacy.basis.publicBodyGenericCitation');
  return t('documents.privacy.basis.publicBody', { citation });
}

function buildJurisdictionBasisSection(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
): ComposedLegalSection {
  const dpa = ctx.authorities.dataProtectionAuthority;
  const note = ctx.authorities.supervisoryNoteOverride;
  const notePart = note !== null ? t('documents.privacy.basis.notePart', { note }) : '';

  return {
    id: 'jurisdiction-basis',
    heading: t('documents.privacy.basis.heading'),
    paragraphs: [
      resolveBasisParagraph(ctx, t),
      t('documents.privacy.basis.authorityLine', {
        name: dpa.name,
        shortName: dpa.shortName,
        address: dpa.streetAddress,
        email: dpa.email,
        url: dpa.websiteUrl,
        notePart,
      }),
    ],
  };
}

function buildRightsSection(
  ctx: LegalDocumentContext,
  dpa: AuthorityContact,
  t: LegalTranslator,
): ComposedLegalSection {
  return {
    id: 'rights',
    heading: t('documents.privacy.rights.heading'),
    paragraphs: [
      t('documents.privacy.rights.gdprRights'),
      t('documents.privacy.rights.objection'),
      t('documents.privacy.rights.withdrawalComplaint', {
        law: t(PRIVACY_CONSENT_LAW_KEYS[ctx.profile.country]),
        shortName: dpa.shortName,
        url: dpa.websiteUrl,
      }),
      t('documents.privacy.rights.provisionAutomated'),
    ],
  };
}

export function renderPrivacyDocument(
  ctx: LegalDocumentContext,
  t: LegalTranslator,
  format: AppFormatters,
): ComposedLegalDocument {
  const dpa = ctx.authorities.dataProtectionAuthority;
  const countryLabel = t(COUNTRY_NAME_MESSAGE_KEYS[ctx.profile.country]);
  const landScope =
    ctx.jurisdiction.bundesland !== null && ctx.jurisdiction.dataProtectionAct !== null
      ? ` · ${ctx.jurisdiction.bundesland} · ${ctx.jurisdiction.dataProtectionAct}`
      : '';

  const sections = numberDocumentSections(
    [
      buildControllerSection(ctx, t),
      buildDpoSection(ctx, t),
      buildJurisdictionBasisSection(ctx, t),
      buildPrivacyInfraSection(ctx, t, format),
      buildPrivacyComponentSection(ctx, t),
      buildPrivacyRetentionSection(ctx, t, format),
      buildPrivacyOptionalSection(ctx, t),
      buildRightsSection(ctx, dpa, t),
    ].filter(isDefined),
  );

  return {
    kind: 'privacy',
    title: t('documents.privacy.title', { organization: ctx.profile.organizationName }),
    summary: t('documents.privacy.summary'),
    scopeLabel: `${countryLabel}${landScope} · ${dpa.shortName}`,
    sections,
  };
}
