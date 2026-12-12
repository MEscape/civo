import { describe, expect, it } from 'vitest';

import { GetPlatformLegalDocument } from '@modules/legal/application/queries/get-platform-legal-document';
import { LEGAL_DOCUMENT_KINDS } from '@modules/legal/domain/models/jurisdiction';

import { TEST_TENANT_ID } from '../support/legal-fixtures';

describe('GetPlatformLegalDocument', () => {
  it('returns locale-agnostic context for all 5 platform document kinds', () => {
    const query = new GetPlatformLegalDocument({
      platformTenantId: TEST_TENANT_ID,
      settings: {
        externalMapsAllowed: false,
        auditRetentionDays: 365,
        bookingRetentionDays: 180,
      },
    });

    for (const kind of LEGAL_DOCUMENT_KINDS) {
      const result = query.execute({ kind });
      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value.kind).toBe(kind);
        expect(result.value.isDraft).toBe(true);
        expect(result.value.documentContext.authorities.dataProtectionAuthority.shortName).toBe(
          'BayLDA',
        );
      }
    }
  });

  it('captures consent obligations and configured retention windows', () => {
    const withMaps = new GetPlatformLegalDocument({
      platformTenantId: TEST_TENANT_ID,
      settings: {
        externalMapsAllowed: true,
        auditRetentionDays: 365,
        bookingRetentionDays: 180,
      },
    });
    const cookieRes = withMaps.execute({ kind: 'cookie-policy' });
    expect(cookieRes.isOk()).toBe(true);
    if (cookieRes.isOk()) {
      expect(cookieRes.value.documentContext.profile.externalMapsEnabled).toBe(true);
      expect(cookieRes.value.documentContext.obligations.consentConfig.requiresConsentBanner).toBe(
        true,
      );
      expect(
        cookieRes.value.documentContext.obligations.activeCapabilities.map((c) => c.capability),
      ).toEqual(['external_map_tiles']);
      expect(cookieRes.value.isDraft).toBe(true);
    }

    const privacyRes = withMaps.execute({ kind: 'privacy' });
    expect(privacyRes.isOk()).toBe(true);
    if (privacyRes.isOk()) {
      expect(privacyRes.value.documentContext.runtime.auditRetentionDays).toBe(365);
      expect(privacyRes.value.documentContext.runtime.bookingRetentionDays).toBe(180);
    }
  });

  it('clears draft status and discloses configured platform operator and hosting stack', () => {
    const query = new GetPlatformLegalDocument({
      platformTenantId: TEST_TENANT_ID,
      settings: {
        externalMapsAllowed: false,
        auditRetentionDays: 365,
        bookingRetentionDays: 90,
        sessionExpiresInSeconds: 172_800,
        infrastructure: {
          hostingProvider: 'Oracle Cloud Infrastructure (OCI)',
          hostingRegion: 'eu-frankfurt-1',
          hostingCountry: 'DE',
          hostingSafeguards: 'Art. 28 Oracle DPA',
          cdnProvider: 'Cloudflare',
          cdnRegion: 'EU Edge',
          cdnSafeguards: 'DPF & SCCs',
          databaseProvider: 'Neon PostgreSQL',
          databaseRegion: 'aws-eu-central-1',
          storageProvider: 'Neon Object Storage',
          storageRegion: 'aws-eu-central-1',
          redisProvider: 'Upstash Redis',
          redisRegion: 'eu-central-1',
          mailProviderName: 'Resend',
          mailRegion: 'eu-west-1',
        },
      },
      platformOperator: {
        name: 'Civo GovTech GmbH',
        legalForm: 'GmbH',
        entityKind: 'private_organization',
        country: 'DE',
        bundesland: 'DE-BY',
        streetAddress: 'Beispielstraße 1',
        postalCode: '80333',
        city: 'München',
        representatives: 'Max Mustermann',
        email: 'kontakt@civo.example',
        phone: '+49 89 123456',
        websiteUrl: 'https://civo.example',
        registerCourt: 'Amtsgericht München',
        registerNumber: 'HRB 123456',
        vatId: null,
        dpoName: null,
        dpoEmail: null,
        dpoPhone: null,
        dpoAddress: null,
        contentResponsibleName: null,
        contentResponsibleAddress: null,
        accessibilityFeedbackEmail: null,
        accessibilityFeedbackUrl: null,
      },
    });

    const notice = query.execute({ kind: 'legal-notice' });
    expect(notice.isOk()).toBe(true);
    if (notice.isOk()) {
      expect(notice.value.isDraft).toBe(false);
      expect(notice.value.documentContext.profile.registerNumber).toBe('HRB 123456');
      expect(notice.value.documentContext.profile.organizationName).toBe('Civo GovTech GmbH');
    }

    const privacy = query.execute({ kind: 'privacy' });
    expect(privacy.isOk()).toBe(true);
    if (privacy.isOk()) {
      const { infrastructure, sessionDuration } = privacy.value.documentContext.runtime;
      expect(infrastructure?.hostingProvider).toBe('Oracle Cloud Infrastructure (OCI)');
      expect(infrastructure?.databaseProvider).toBe('Neon PostgreSQL');
      expect(sessionDuration).toEqual({ unit: 'day', count: 2 });
    }
  });

  it('derives requiresConsentBanner on platform documents when analytics or session replay is enabled', () => {
    const query = new GetPlatformLegalDocument({
      platformTenantId: TEST_TENANT_ID,
      settings: {
        externalMapsAllowed: false,
        analyticsEnabled: true,
        analyticsProvider: 'PostHog',
        sessionReplayEnabled: true,
        auditRetentionDays: 365,
        bookingRetentionDays: 180,
      },
    });
    const res = query.execute({ kind: 'cookie-policy' });
    expect(res.isOk()).toBe(true);
    if (res.isOk()) {
      expect(res.value.documentContext.obligations.consentConfig.requiresConsentBanner).toBe(true);
      expect(res.value.documentContext.profile.analyticsProvider).toBe('PostHog');
      expect(res.value.documentContext.profile.sessionReplayEnabled).toBe(true);
    }
  });
});
