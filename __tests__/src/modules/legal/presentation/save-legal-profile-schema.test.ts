import { describe, expect, it } from 'vitest';

import {
  legalProfileFormSchema,
  saveLegalProfileSchema,
} from '@modules/legal/presentation/schemas/save-legal-profile-schema';

describe('legal profile presentation schemas', () => {
  const validForm = {
    organizationName: 'Stadt Würzburg',
    legalForm: 'Körperschaft des öffentlichen Rechts',
    streetAddress: 'Rückermainstraße 2',
    postalCode: '97070',
    city: 'Würzburg',
    country: 'DE' as const,
    bundesland: 'DE-BY' as const,
    entityKind: 'public_body' as const,
    representatives: 'Oberbürgermeister Martin Heilig',
    email: 'info@stadt.wuerzburg.de',
    phone: '+49 931 37-0',
    fax: '',
    websiteUrl: 'https://www.wuerzburg.de',
    registerCourt: '',
    registerNumber: '',
    vatId: 'DE 134 195 292',
    supervisoryAuthorityOverride: '',
    contentResponsibleName: 'Christian Weiß',
    contentResponsibleAddress: 'Rückermainstraße 2, 97070 Würzburg',
    dpoName: 'Behördlicher Datenschutzbeauftragter',
    dpoEmail: 'datenschutz@stadt.wuerzburg.de',
    dpoPhone: '+49 931 37-0',
    dpoAddress: 'Rückermainstraße 2, 97070 Würzburg',
    accessibilityStatus: 'partially_compliant' as const,
    accessibilityMethod: 'self_assessment' as const,
    accessibilityStatementDate: '2026-01-15',
    accessibilityReviewDate: '',
    nonAccessibleItems: '',
    accessibilityFeedbackName: 'Fachstelle Inklusion',
    accessibilityFeedbackEmail: 'inklusion@stadt.wuerzburg.de',
    accessibilityFeedbackPhone: '',
    accessibilityFeedbackAddress: '',
    accessibilityFeedbackUrl: 'https://www.wuerzburg.de/barrierefreiheit',
    externalMapsEnabled: false,
    analyticsEnabled: false,
    analyticsProvider: '',
    sessionReplayEnabled: false,
    marketingPixelsEnabled: false,
    customProcessors: [],
  };

  it('accepts valid form values and coerces blank optional strings via saveLegalProfileSchema', () => {
    expect(legalProfileFormSchema.safeParse(validForm).success).toBe(true);

    const parsed = saveLegalProfileSchema.safeParse({
      ...validForm,
      websiteId: 'wuerzburg-de',
      fax: '   ',
      accessibilityReviewDate: '',
      customProcessors: [],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.fax).toBeNull();
      expect(parsed.data.accessibilityReviewDate).toBeNull();
      expect(parsed.data.websiteUrl).toBe('https://www.wuerzburg.de');
    }
  });

  it('rejects missing organizationName, invalid email, invalid URL, and bad ISO date', () => {
    const parsed = legalProfileFormSchema.safeParse({
      ...validForm,
      organizationName: '',
      email: 'not-valid',
      websiteUrl: 'not-a-url',
      accessibilityStatementDate: '15.01.2026',
      accessibilityReviewDate: '2026-02-31',
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const paths = parsed.error.issues.map((issue) => issue.path[0]);
      expect(paths).toEqual(
        expect.arrayContaining([
          'organizationName',
          'email',
          'websiteUrl',
          'accessibilityStatementDate',
          'accessibilityReviewDate',
        ]),
      );
    }
  });
});
