import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LegalProfileView } from '@modules/legal/application/contracts/legal-views';
import { saveLegalProfileAction } from '@modules/legal/presentation/actions/save-legal-profile-action';

import { okAsync } from '@lib/result';

const actionState = vi.hoisted(() => ({
  saveExecute: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateLocalizedPath: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: actionState.revalidatePath,
}));

vi.mock('@i18n/server', () => ({
  revalidateLocalizedPath: actionState.revalidateLocalizedPath,
}));

vi.mock('@modules/legal/composition', () => ({
  getLegalCommands: () => ({
    saveLegalProfile: {
      execute: actionState.saveExecute,
    },
  }),
}));

function makeSavedProfile(updatedAt: Date): LegalProfileView {
  return {
    id: '00000000-0000-4000-8000-000000000010',
    websiteId: 'site-wue',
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
    fax: null,
    websiteUrl: 'https://www.wuerzburg.de',
    registerCourt: null,
    registerNumber: null,
    vatId: null,
    supervisoryAuthorityOverride: null,
    contentResponsibleName: null,
    contentResponsibleAddress: null,
    dpoName: null,
    dpoEmail: null,
    dpoPhone: null,
    dpoAddress: null,
    accessibilityStatus: 'partially_compliant',
    accessibilityMethod: 'self_assessment',
    accessibilityStatementDate: null,
    accessibilityReviewDate: null,
    nonAccessibleItems: null,
    accessibilityFeedbackName: null,
    accessibilityFeedbackEmail: null,
    accessibilityFeedbackPhone: null,
    accessibilityFeedbackAddress: null,
    accessibilityFeedbackUrl: null,
    externalMapsEnabled: false,
    analyticsEnabled: false,
    analyticsProvider: null,
    sessionReplayEnabled: false,
    marketingPixelsEnabled: false,
    customProcessors: [],
    updatedAt,
  };
}

describe('saveLegalProfileAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects malformed input at the schema boundary without invoking saveLegalProfile', async () => {
    const res = await saveLegalProfileAction({ websiteId: '' });

    expect(res.ok).toBe(false);
    expect(actionState.saveExecute).not.toHaveBeenCalled();
    expect(actionState.revalidateLocalizedPath).not.toHaveBeenCalled();
  });

  it('saves valid input, revalidates routes, and serializes updatedAt as ISO string', async () => {
    const saved = makeSavedProfile(new Date('2026-05-02T09:30:00.000Z'));
    actionState.saveExecute.mockReturnValueOnce(okAsync(saved));

    const res = await saveLegalProfileAction({
      websiteId: saved.websiteId,
      organizationName: saved.organizationName,
      legalForm: saved.legalForm,
      streetAddress: saved.streetAddress,
      postalCode: saved.postalCode,
      city: saved.city,
      country: saved.country,
      bundesland: saved.bundesland,
      entityKind: saved.entityKind,
      representatives: saved.representatives,
      email: saved.email,
      phone: saved.phone,
      fax: saved.fax,
      websiteUrl: saved.websiteUrl,
      registerCourt: saved.registerCourt,
      registerNumber: saved.registerNumber,
      vatId: saved.vatId,
      supervisoryAuthorityOverride: saved.supervisoryAuthorityOverride,
      contentResponsibleName: saved.contentResponsibleName,
      contentResponsibleAddress: saved.contentResponsibleAddress,
      dpoName: saved.dpoName,
      dpoEmail: saved.dpoEmail,
      dpoPhone: saved.dpoPhone,
      dpoAddress: saved.dpoAddress,
      accessibilityStatus: saved.accessibilityStatus,
      accessibilityMethod: saved.accessibilityMethod,
      accessibilityStatementDate: saved.accessibilityStatementDate,
      accessibilityReviewDate: saved.accessibilityReviewDate,
      nonAccessibleItems: saved.nonAccessibleItems,
      accessibilityFeedbackName: saved.accessibilityFeedbackName,
      accessibilityFeedbackEmail: saved.accessibilityFeedbackEmail,
      accessibilityFeedbackPhone: saved.accessibilityFeedbackPhone,
      accessibilityFeedbackAddress: saved.accessibilityFeedbackAddress,
      accessibilityFeedbackUrl: saved.accessibilityFeedbackUrl,
      externalMapsEnabled: saved.externalMapsEnabled,
      analyticsEnabled: saved.analyticsEnabled,
      analyticsProvider: saved.analyticsProvider,
      sessionReplayEnabled: saved.sessionReplayEnabled,
      marketingPixelsEnabled: saved.marketingPixelsEnabled,
      customProcessors: [...saved.customProcessors],
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.updatedAt).toBe('2026-05-02T09:30:00.000Z');
      expect(res.data.organizationName).toBe(saved.organizationName);
    }
    expect(actionState.revalidateLocalizedPath).toHaveBeenCalledWith(
      `/websites/${saved.websiteId}/legal`,
    );
    expect(actionState.revalidatePath).toHaveBeenCalledWith(
      '/[locale]/(protected)/websites/[websiteId]',
      'layout',
    );
  });
});
