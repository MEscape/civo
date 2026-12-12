import { describe, expect, it } from 'vitest';

import { toTenantId } from '@modules/auth';
import { toLegalProfileId, toWebsiteId } from '@modules/legal/domain/models/ids';
import {
  buildDefaultLegalProfile,
  resolveDefaultLegalForm,
  validateLegalProfileDraft,
} from '@modules/legal/domain/models/legal-profile';

const DEFAULT_INPUT = {
  websiteId: toWebsiteId('site-1'),
  tenantId: toTenantId('site-1'),
  hints: { websiteName: 'Stadt Test' },
  fallbackId: toLegalProfileId('default:site-1'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('legal-profile domain validation and defaults', () => {
  it('builds initial website draft with specified jurisdiction hints and conservative defaults', () => {
    const built = buildDefaultLegalProfile({
      websiteId: toWebsiteId('site-1'),
      tenantId: toTenantId('site-1'),
      hints: {
        websiteName: 'Stadt Bamberg',
        country: 'DE',
        bundesland: 'DE-BY',
        entityKind: 'public_body',
      },
      fallbackId: toLegalProfileId('default:site-1'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    expect(built.id).toBe('default:site-1');
    expect(built.websiteId).toBe('site-1');
    expect(built.organizationName).toBe('Stadt Bamberg');
    expect(built.country).toBe('DE');
    expect(built.bundesland).toBe('DE-BY');
    expect(built.entityKind).toBe('public_body');
    expect(built.externalMapsEnabled).toBe(false);
    expect(built.analyticsEnabled).toBe(false);
    expect(built.sessionReplayEnabled).toBe(false);
    expect(built.marketingPixelsEnabled).toBe(false);
  });

  it('rejects empty organization name, invalid emails, invalid URLs, and non-ISO dates', () => {
    const base = buildDefaultLegalProfile(DEFAULT_INPUT);
    const invalid = validateLegalProfileDraft({
      ...base,
      organizationName: '   ',
      email: 'not-an-email',
      dpoEmail: 'bad-dpo',
      websiteUrl: 'ftp://not-http',
      accessibilityFeedbackEmail: 'bad-a11y',
      accessibilityFeedbackUrl: 'javascript:alert(1)',
      accessibilityStatementDate: '2026-02-31',
      accessibilityReviewDate: '2026/02/01',
    });

    expect(invalid.isErr()).toBe(true);
    if (invalid.isErr()) {
      expect(invalid.error.fieldErrors).toEqual(
        expect.objectContaining({
          organizationName: expect.any(Array),
          email: expect.any(Array),
          dpoEmail: expect.any(Array),
          websiteUrl: expect.any(Array),
          accessibilityFeedbackEmail: expect.any(Array),
          accessibilityFeedbackUrl: expect.any(Array),
          accessibilityStatementDate: expect.any(Array),
          accessibilityReviewDate: expect.any(Array),
        }),
      );
    }
  });

  it('sanitizes valid drafts, trims blank optionals to null, and drops blank custom processors', () => {
    const base = buildDefaultLegalProfile(DEFAULT_INPUT);
    const valid = validateLegalProfileDraft({
      ...base,
      organizationName: '  Stadt Test  ',
      email: 'info@test.de',
      phone: ' +49 931 1234 ',
      fax: '   ',
      websiteUrl: 'https://test.de',
      accessibilityStatementDate: '2026-05-01',
      customProcessors: [
        { id: '', name: '   ', purpose: 'Ignored', country: '', legalBasis: '', safeguards: '' },
        {
          id: '',
          name: '  EU Host  ',
          purpose: '  Web hosting  ',
          country: 'DE',
          legalBasis: 'Art. 28 GDPR',
          safeguards: 'EU DC',
        },
        {
          id: '',
          name: 'EU Host',
          purpose: 'Secondary CDN',
          country: 'DE',
          legalBasis: 'Art. 28 GDPR',
          safeguards: 'EU DC',
        },
      ],
    });

    expect(valid.isOk()).toBe(true);
    if (valid.isOk()) {
      expect(valid.value.organizationName).toBe('Stadt Test');
      expect(valid.value.fax).toBeNull();
      expect(valid.value.accessibilityStatementDate).toBe('2026-05-01');
      expect(valid.value.customProcessors).toEqual([
        {
          id: 'EU Host',
          name: 'EU Host',
          purpose: 'Web hosting',
          country: 'DE',
          legalBasis: 'Art. 28 GDPR',
          safeguards: 'EU DC',
        },
        {
          id: 'EU Host-2',
          name: 'EU Host',
          purpose: 'Secondary CDN',
          country: 'DE',
          legalBasis: 'Art. 28 GDPR',
          safeguards: 'EU DC',
        },
      ]);
    }
  });

  it('resolves default legal forms for DE regimes', () => {
    expect(resolveDefaultLegalForm('DE', 'public_body')).toBe(
      'Körperschaft des öffentlichen Rechts',
    );
    expect(resolveDefaultLegalForm('DE', 'private_organization')).toBe('GmbH');
  });
});
