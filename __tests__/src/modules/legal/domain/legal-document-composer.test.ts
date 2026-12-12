import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { deLegal, enLegal } from '@modules/legal';
import { LEGAL_DOCUMENT_KINDS } from '@modules/legal/domain/models/jurisdiction';
import { buildLegalDocumentContext } from '@modules/legal/domain/models/legal-document-context';
import { evaluateWebsiteLegalCompliance } from '@modules/legal/domain/models/legal-evaluation';
import {
  renderAllLegalDocuments,
  renderLegalDocument,
} from '@modules/legal/presentation/documents/compose-localized-documents';
import type { LegalTranslator } from '@modules/legal/presentation/translation/translator';

import { createAppFormatters } from '@i18n/formatters/app-formatters';

import { TEST_MUNICIPAL_LEGAL_PROFILE } from '../support/legal-fixtures';

function makeTranslator(locale: 'de' | 'en'): LegalTranslator {
  const messages = locale === 'de' ? deLegal : enLegal;
  return createTranslator({ locale, messages, namespace: 'legal' });
}

describe('buildLegalDocumentContext & localized document renderer', () => {
  it('composes all 5 statutory document kinds in both German and English for a municipal DE-BY profile', () => {
    const evaluation = evaluateWebsiteLegalCompliance(
      TEST_MUNICIPAL_LEGAL_PROFILE,
      [
        {
          pageId: 'p1',
          path: 'buergerservice',
          title: 'Bürgerservice',
          capabilities: ['citizen_booking_form', 'open_data_attribution'],
        },
        {
          pageId: 'p2',
          path: 'news',
          title: 'Aktuelles',
          capabilities: ['editorial_press_mstv'],
        },
      ],
      { runtimeExternalMapsAllowed: false },
    );

    const context = buildLegalDocumentContext(TEST_MUNICIPAL_LEGAL_PROFILE, evaluation, {
      auditRetentionDays: 365,
      bookingRetentionDays: 180,
      sessionExpiresInSeconds: 86_400,
      infrastructure: {
        hostingProvider: 'Oracle Cloud Infrastructure (OCI)',
        hostingRegion: 'eu-frankfurt-1',
        hostingCountry: 'DE',
        hostingSafeguards: 'Art. 28 DPA',
        cdnProvider: 'Cloudflare',
        cdnRegion: 'EU Edge',
        cdnSafeguards: 'DPF & SCCs',
        databaseProvider: 'Neon Managed PostgreSQL',
        databaseRegion: 'aws-eu-central-1',
        storageProvider: 'Neon Object Storage',
        storageRegion: 'aws-eu-central-1',
        redisProvider: 'Upstash Redis',
        redisRegion: 'eu-central-1',
        mailProviderName: 'Resend',
        mailRegion: 'eu-west-1',
      },
    });

    for (const locale of ['de', 'en'] as const) {
      const t = makeTranslator(locale);
      const format = createAppFormatters(locale);
      const bundle = renderAllLegalDocuments(context, t, format);

      for (const kind of LEGAL_DOCUMENT_KINDS) {
        const doc = bundle[kind];
        expect(doc.kind).toBe(kind);
        expect(doc.scopeLabel.length).toBeGreaterThan(3);
        expect(doc.title.length).toBeGreaterThan(3);
        expect(doc.sections.length).toBeGreaterThanOrEqual(2);
        expect(renderLegalDocument(kind, context, { t, format })).toEqual(doc);
      }

      expect(bundle.privacy.sections[0]?.heading).toContain(
        locale === 'de' ? 'Verantwortlicher' : 'Controller',
      );

      const fullPrivacyText = bundle.privacy.sections.flatMap((s) => s.paragraphs).join('\n');
      expect(fullPrivacyText).toContain('BayLfD');
      expect(fullPrivacyText).toContain('Martin Test');
      expect(fullPrivacyText).toContain('180');
      expect(fullPrivacyText).toContain('Oracle Cloud Infrastructure (OCI)');
      expect(fullPrivacyText).toContain('eu-frankfurt-1');
      expect(fullPrivacyText).toContain('Art. 21');
      expect(fullPrivacyText).toContain('Art. 22');

      const noticeText = bundle['legal-notice'].sections.flatMap((s) => s.paragraphs).join('\n');
      expect(noticeText).toContain('Christian Weiß');
      expect(noticeText).toContain('Regierung von Unterfranken');
    }
  });

  it('includes BFSG market surveillance body (MLBF AöR), EU ODR repeal, and country-specific notice citations', () => {
    const privateProfile = {
      ...TEST_MUNICIPAL_LEGAL_PROFILE,
      organizationName: 'BürgerPortal Services GmbH',
      entityKind: 'private_organization' as const,
      registerCourt: 'Amtsgericht Testburg',
      registerNumber: 'HRB 99999',
      customProcessors: [
        {
          id: 'eu-cdn',
          name: 'EU Media Proxy',
          purpose: 'Image delivery',
          country: 'Germany',
          legalBasis: 'Art. 6(1)(f) GDPR',
          safeguards: 'EU hosting',
        },
      ],
    };
    const evaluation = evaluateWebsiteLegalCompliance(
      privateProfile,
      [
        {
          pageId: 'p1',
          path: 'booking',
          title: 'Booking',
          capabilities: ['bfsg_electronic_booking'],
        },
      ],
      { runtimeExternalMapsAllowed: false },
    );

    const a11yContext = buildLegalDocumentContext(privateProfile, evaluation, {
      auditRetentionDays: 90,
      bookingRetentionDays: 90,
    });
    const tEn = makeTranslator('en');
    const formatEn = createAppFormatters('en');
    const tDe = makeTranslator('de');
    const formatDe = createAppFormatters('de');

    const a11yEn = renderLegalDocument('accessibility', a11yContext, { t: tEn, format: formatEn });
    const privacyEn = renderLegalDocument('privacy', a11yContext, { t: tEn, format: formatEn });
    const noticeDe = renderLegalDocument('legal-notice', a11yContext, { t: tDe, format: formatDe });

    expect(a11yEn.sections.flatMap((s) => s.paragraphs).join(' ')).toContain('MLBF');
    expect(a11yEn.sections.flatMap((s) => s.paragraphs).join(' ')).toContain(
      'partially compliant with WCAG',
    );
    if (privateProfile.accessibilityStatementDate !== null) {
      expect(a11yEn.sections.flatMap((s) => s.paragraphs).join(' ')).toContain(
        formatEn.calendarDate(privateProfile.accessibilityStatementDate),
      );
    }
    expect(privacyEn.sections.flatMap((s) => s.paragraphs).join(' ')).toContain('EU Media Proxy');
    expect(privacyEn.sections.flatMap((s) => s.paragraphs).join(' ')).toContain('BayLDA');
    expect(noticeDe.sections.flatMap((s) => s.paragraphs).join(' ')).toContain('HRB 99999');
  });

  it('omits German federal conciliation/BFSG bodies for public bodies, avoids dangling address commas, and localizes runtime infra presets', () => {
    const emptyAddressDeProfile = {
      ...TEST_MUNICIPAL_LEGAL_PROFILE,
      country: 'DE' as const,
      entityKind: 'public_body' as const,
      streetAddress: '',
      postalCode: '',
      city: '',
      customProcessors: [
        {
          id: 'blank-opt',
          name: 'Optional Empty Vendor',
          purpose: '',
          country: '',
          legalBasis: '',
          safeguards: '',
        },
      ],
    };
    const evaluation = evaluateWebsiteLegalCompliance(
      emptyAddressDeProfile,
      [
        {
          pageId: 'p1',
          path: 'booking',
          title: 'Booking',
          capabilities: ['bfsg_electronic_booking'],
        },
      ],
      { runtimeExternalMapsAllowed: false },
    );
    const ctx = buildLegalDocumentContext(emptyAddressDeProfile, evaluation, {
      auditRetentionDays: 365,
      bookingRetentionDays: 90,
    });

    const tDe = makeTranslator('de');
    const formatDe = createAppFormatters('de');
    const privacyDe = renderLegalDocument('privacy', ctx, { t: tDe, format: formatDe });
    const noticeDe = renderLegalDocument('legal-notice', ctx, { t: tDe, format: formatDe });
    const a11yDe = renderLegalDocument('accessibility', ctx, { t: tDe, format: formatDe });

    const privacyText = privacyDe.sections.flatMap((s) => s.paragraphs).join('\n');
    expect(privacyText).not.toContain(',  ');
    expect(privacyText).not.toContain('():');
    expect(privacyText).toContain('Optional Empty Vendor');
    expect(privacyText).toContain('Konfigurierter Anwendungsserver');
    expect(privacyText).toContain('DE / EU');
    expect(privacyDe.sections.map((s, i) => s.heading.startsWith(`${String(i + 1)}. `))).toEqual(
      privacyDe.sections.map(() => true),
    );

    const noticeText = noticeDe.sections.flatMap((s) => s.paragraphs).join('\n');
    expect(noticeText).not.toContain(',  ');

    const a11yText = a11yDe.sections.flatMap((s) => s.paragraphs).join('\n');
    expect(a11yText).not.toContain('Schlichtungsstelle');
    expect(a11yText).not.toContain('MLBF');
  });
});
