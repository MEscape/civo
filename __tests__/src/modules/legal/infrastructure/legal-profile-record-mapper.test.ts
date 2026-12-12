import { describe, expect, it, vi } from 'vitest';

import {
  LEGAL_PROFILE_SELECT,
  toLegalProfile,
  toLegalProfilePersistenceFields,
  type LegalProfileRecord,
} from '@modules/legal/infrastructure/prisma/legal-profile-record-mapper';

vi.mock('@modules/auth', async () => import('@modules/auth/domain/models/ids'));
vi.mock('@lib/db', async () => ({
  ...(await import('@lib/db/temporal')),
  ...(await import('@lib/db/to-json-value')),
}));

const BASE_RECORD: LegalProfileRecord = {
  id: '00000000-0000-4000-8000-000000000010',
  tenantId: 'tenant-wue',
  websiteId: 'website-wue',
  organizationName: 'Stadt Würzburg',
  legalForm: 'Körperschaft des öffentlichen Rechts',
  streetAddress: 'Rückermainstraße 2',
  postalCode: '97070',
  city: 'Würzburg',
  country: 'DE',
  bundesland: 'DE-BY',
  entityKind: 'public_body',
  representatives: 'Oberbürgermeister',
  email: 'info@wuerzburg.de',
  phone: '+49 931 370',
  fax: '+49 931 373373',
  websiteUrl: 'https://www.wuerzburg.de',
  registerCourt: null,
  registerNumber: null,
  vatId: 'DE134180000',
  supervisoryAuthorityOverride: null,
  contentResponsibleName: 'Pressestelle',
  contentResponsibleAddress: 'Rückermainstraße 2, 97070 Würzburg',
  dpoName: 'Datenschutzbeauftragter',
  dpoEmail: 'datenschutz@wuerzburg.de',
  dpoPhone: '+49 931 372000',
  dpoAddress: 'Rückermainstraße 2, 97070 Würzburg',
  accessibilityStatus: 'partially_compliant',
  accessibilityMethod: 'third_party_assessment',
  accessibilityStatementDate: '2026-01-15',
  accessibilityReviewDate: '2026-06-01',
  nonAccessibleItems: 'Alte PDF-Dokumente',
  accessibilityFeedbackName: 'Barrierefrei-Team',
  accessibilityFeedbackEmail: 'barrierefrei@wuerzburg.de',
  accessibilityFeedbackPhone: '+49 931 372100',
  accessibilityFeedbackAddress: 'Rückermainstraße 2, 97070 Würzburg',
  accessibilityFeedbackUrl: 'https://www.wuerzburg.de/barrierefrei',
  externalMapsEnabled: true,
  analyticsEnabled: true,
  analyticsProvider: 'Matomo (self-hosted)',
  sessionReplayEnabled: false,
  marketingPixelsEnabled: false,
  customProcessorsJson: [
    {
      id: 'proc-1',
      name: 'Civic Analytics',
      purpose: 'Usage statistics',
      country: 'DE',
      legalBasis: 'Art. 6(1)(e) DSGVO',
      safeguards: 'AVV',
    },
    {
      id: '   ',
      name: 'Fallback ID Processor',
      purpose: 'Hosting',
      country: 'DE',
      legalBasis: 'Art. 6(1)(e) DSGVO',
      safeguards: 'ISO 27001',
    },
  ],
  updatedAt: { epochMilliseconds: 1_700_000_000_000 },
};

describe('legal-profile-record-mapper', () => {
  it('selects all record columns without omissions', () => {
    expect(LEGAL_PROFILE_SELECT).toContain('organizationName');
    expect(LEGAL_PROFILE_SELECT).toContain('customProcessorsJson');
    expect(LEGAL_PROFILE_SELECT).toContain('updatedAt');
  });

  it('maps a persisted LegalProfileRecord including sanitized custom processors', () => {
    const profile = toLegalProfile(BASE_RECORD)._unsafeUnwrap();

    expect(profile.id).toBe(BASE_RECORD.id);
    expect(profile.websiteId).toBe(BASE_RECORD.websiteId);
    expect(profile.tenantId).toBe(BASE_RECORD.tenantId);
    expect(profile.country).toBe('DE');
    expect(profile.bundesland).toBe('DE-BY');
    expect(profile.entityKind).toBe('public_body');
    expect(profile.accessibilityStatus).toBe('partially_compliant');
    expect(profile.accessibilityMethod).toBe('third_party_assessment');
    expect(profile.updatedAt).toEqual(new Date(1_700_000_000_000));
    expect(profile.customProcessors).toEqual([
      {
        id: 'proc-1',
        name: 'Civic Analytics',
        purpose: 'Usage statistics',
        country: 'DE',
        legalBasis: 'Art. 6(1)(e) DSGVO',
        safeguards: 'AVV',
      },
      {
        id: 'Fallback ID Processor',
        name: 'Fallback ID Processor',
        purpose: 'Hosting',
        country: 'DE',
        legalBasis: 'Art. 6(1)(e) DSGVO',
        safeguards: 'ISO 27001',
      },
    ]);
  });

  it('fails explicitly when stored enum columns or customProcessorsJson hold corrupt values', () => {
    const badEnums = toLegalProfile({
      ...BASE_RECORD,
      country: 'UNKNOWN',
      bundesland: 'DE-XX',
      entityKind: 'obsolete_kind',
      accessibilityStatus: 'bad_status',
      accessibilityMethod: 'bad_method',
      customProcessorsJson: 'corrupted-not-an-array',
    });

    expect(badEnums.isErr()).toBe(true);
    if (badEnums.isErr()) {
      expect(badEnums.error).toMatchObject({
        kind: 'infrastructure',
        code: 'legal.persistence_failed',
      });
    }

    const badJson = toLegalProfile({
      ...BASE_RECORD,
      customProcessorsJson: 'corrupted-not-an-array',
    });
    expect(badJson.isErr()).toBe(true);

    for (const invalidProcessors of [
      [null],
      ['not-an-object'],
      [{ id: 'blank-name', name: '   ' }],
      [{ id: 123, name: 'Numeric Fields Host', purpose: null, country: 42 }],
    ]) {
      const invalidResult = toLegalProfile({
        ...BASE_RECORD,
        customProcessorsJson: invalidProcessors,
      });
      expect(invalidResult.isErr()).toBe(true);
      if (invalidResult.isErr()) {
        expect(invalidResult.error).toMatchObject({
          kind: 'infrastructure',
          code: 'legal.persistence_failed',
        });
      }
    }
  });

  it('defaults omitted optional processor fields to empty strings and falls back id to name', () => {
    const mapped = toLegalProfile({
      ...BASE_RECORD,
      customProcessorsJson: [{ name: '  Omitted Fields Host  ' }],
    })._unsafeUnwrap();

    expect(mapped.customProcessors).toEqual([
      {
        id: 'Omitted Fields Host',
        name: 'Omitted Fields Host',
        purpose: '',
        country: '',
        legalBasis: '',
        safeguards: '',
      },
    ]);
  });

  it('serializes LegalProfileDraft fields for persistence writes', () => {
    const profile = toLegalProfile(BASE_RECORD)._unsafeUnwrap();
    const fields = toLegalProfilePersistenceFields(profile);

    expect(fields.organizationName).toBe('Stadt Würzburg');
    expect(fields.bundesland).toBe('DE-BY');
    expect(fields.externalMapsEnabled).toBe(true);
    expect(fields.customProcessorsJson).toEqual(profile.customProcessors);
  });
});
