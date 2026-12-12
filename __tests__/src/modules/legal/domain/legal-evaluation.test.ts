import { describe, expect, it } from 'vitest';

import { evaluateWebsiteLegalCompliance } from '@modules/legal/domain/models/legal-evaluation';

import { TEST_MUNICIPAL_LEGAL_PROFILE } from '../support/legal-fixtures';

describe('evaluateWebsiteLegalCompliance', () => {
  it('does not trigger a consent banner for strictly necessary municipal components and deduplicates capabilities', () => {
    const result = evaluateWebsiteLegalCompliance(
      TEST_MUNICIPAL_LEGAL_PROFILE,
      [
        {
          pageId: 'p1',
          path: 'buergerservice',
          title: 'Bürgerservice',
          capabilities: ['citizen_booking_form', 'citizen_data_retention'],
        },
        {
          pageId: 'p2',
          path: 'kontakt',
          title: 'Kontakt',
          capabilities: ['citizen_booking_form', 'external_map_tiles'],
        },
      ],
      { runtimeExternalMapsAllowed: false },
    );

    expect(result.consentConfig.requiresConsentBanner).toBe(false);
    expect(result.requiresExternalMapDisclosure).toBe(false);
    expect(result.requiresMstvEditorialLead).toBe(false);
    expect(result.requiresBfsgDisclosure).toBe(false);
    expect(result.blockingCount).toBe(0);

    const bookingCap = result.activeCapabilities.find(
      (c) => c.capability === 'citizen_booking_form',
    );
    expect(bookingCap?.pagePaths).toEqual(['buergerservice', 'kontakt']);
    expect(result.activeCapabilities.some((c) => c.capability === 'external_map_tiles')).toBe(
      false,
    );
    expect(result.requiredActions.some((a) => a.code === 'bavaria_authority_split_public')).toBe(
      true,
    );

    const privateResult = evaluateWebsiteLegalCompliance(
      { ...TEST_MUNICIPAL_LEGAL_PROFILE, entityKind: 'private_organization' },
      [],
      { runtimeExternalMapsAllowed: false },
    );
    expect(
      privateResult.requiredActions.some((a) => a.code === 'bavaria_authority_split_private'),
    ).toBe(true);
  });

  it('requires opt-in consent banner and updates consentVersionHash when external maps, analytics, replay, or pixels become active', () => {
    const baseline = evaluateWebsiteLegalCompliance(
      TEST_MUNICIPAL_LEGAL_PROFILE,
      [
        {
          pageId: 'p1',
          path: 'map',
          title: 'Karte',
          capabilities: ['external_map_tiles'],
        },
      ],
      { runtimeExternalMapsAllowed: false, websiteScope: 'site-1' },
    );

    const withMapsAndNews = evaluateWebsiteLegalCompliance(
      {
        ...TEST_MUNICIPAL_LEGAL_PROFILE,
        entityKind: 'private_organization',
        contentResponsibleName: null,
        analyticsEnabled: true,
        analyticsProvider: 'PostHog EU',
        sessionReplayEnabled: true,
        externalMapsEnabled: true,
      },
      [
        {
          pageId: 'p1',
          path: 'map',
          title: 'Karte',
          capabilities: ['external_map_tiles', 'editorial_press_mstv', 'bfsg_electronic_booking'],
        },
      ],
      { runtimeExternalMapsAllowed: true, websiteScope: 'site-1' },
    );

    expect(withMapsAndNews.consentConfig.requiresConsentBanner).toBe(true);
    expect(withMapsAndNews.requiresExternalMapDisclosure).toBe(true);
    expect(withMapsAndNews.requiresMstvEditorialLead).toBe(true);
    expect(withMapsAndNews.requiresBfsgDisclosure).toBe(true);
    expect(withMapsAndNews.blockingCount).toBe(1);
    expect(withMapsAndNews.requiredActions.map((a) => a.code)).toEqual(
      expect.arrayContaining([
        'missing_mstv_responsible',
        'external_maps_disclosure_active',
        'session_replay_high_risk',
        'bfsg_compliance_required',
      ]),
    );
    expect(withMapsAndNews.consentConfig.consentVersionHash).not.toBe(
      baseline.consentConfig.consentVersionHash,
    );
  });

  it('emits blocking identity/contact actions and public DPO warning when controller profile is incomplete', () => {
    const incomplete = evaluateWebsiteLegalCompliance(
      {
        ...TEST_MUNICIPAL_LEGAL_PROFILE,
        organizationName: '   ',
        email: '',
        phone: '',
        dpoEmail: null,
        accessibilityFeedbackEmail: null,
        accessibilityFeedbackUrl: null,
        accessibilityStatementDate: null,
      },
      [],
      { runtimeExternalMapsAllowed: false },
    );

    expect(incomplete.blockingCount).toBe(2);
    expect(incomplete.warningCount).toBe(2);
    expect(incomplete.requiredActions.map((a) => a.code)).toEqual(
      expect.arrayContaining([
        'missing_controller_identity',
        'missing_controller_contact',
        'missing_public_dpo',
        'missing_accessibility_feedback',
        'missing_accessibility_dates',
      ]),
    );
  });

  it('warns on incomplete commercial register, unnamed analytics provider, and missing processor safeguards', () => {
    const result = evaluateWebsiteLegalCompliance(
      {
        ...TEST_MUNICIPAL_LEGAL_PROFILE,
        entityKind: 'private_organization',
        legalForm: 'GmbH',
        registerCourt: null,
        registerNumber: null,
        analyticsEnabled: true,
        analyticsProvider: null,
        customProcessors: [
          {
            id: 'p-1',
            name: 'External Mail',
            purpose: 'Delivery',
            country: 'Germany',
            legalBasis: 'Art. 6(1)(f)',
            safeguards: '',
          },
        ],
      },
      [],
      { runtimeExternalMapsAllowed: false },
    );

    expect(result.requiredActions.map((a) => a.code)).toEqual(
      expect.arrayContaining([
        'missing_commercial_register',
        'missing_analytics_provider',
        'missing_processor_safeguards',
      ]),
    );
  });
});
