import type { ReactNode } from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LegalProfileView } from '@modules/legal/application/contracts/legal-views';
import { saveLegalProfileAction } from '@modules/legal/presentation/actions/save-legal-profile-action';
import { LegalProfileForm } from '@modules/legal/presentation/components/legal-profile-form';
import type { LegalProfileDto } from '@modules/legal/presentation/dto/legal-dto';
import enLegal from '@modules/legal/presentation/i18n/en.json';

import app from '@i18n/messages/en.json';

vi.mock('@modules/legal/presentation/actions/save-legal-profile-action', () => ({
  saveLegalProfileAction: vi.fn(),
}));

beforeEach(() => vi.clearAllMocks());

function Intl({ children }: { readonly children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="en" messages={{ ...enLegal, app }} timeZone="UTC">
      {children}
    </NextIntlClientProvider>
  );
}

const initialProfile: LegalProfileDto = {
  id: '00000000-0000-4000-8000-000000000001',
  websiteId: 'site-1',
  organizationName: 'Stadt Testburg',
  legalForm: 'Körperschaft des öffentlichen Rechts',
  streetAddress: 'Rathausplatz 1',
  postalCode: '97070',
  city: 'Würzburg',
  country: 'DE',
  bundesland: 'DE-BY',
  entityKind: 'public_body',
  representatives: 'Oberbürgermeister Test',
  email: 'info@testburg.de',
  phone: '+49 931 1234',
  fax: null,
  websiteUrl: 'https://testburg.de',
  registerCourt: null,
  registerNumber: null,
  vatId: null,
  supervisoryAuthorityOverride: null,
  contentResponsibleName: 'Jane Doe',
  contentResponsibleAddress: 'Rathausplatz 1',
  dpoName: 'DPO Test',
  dpoEmail: 'datenschutz@testburg.de',
  dpoPhone: null,
  dpoAddress: null,
  accessibilityStatus: 'partially_compliant',
  accessibilityMethod: 'self_assessment',
  accessibilityStatementDate: '2026-01-01',
  accessibilityReviewDate: null,
  nonAccessibleItems: null,
  accessibilityFeedbackName: 'Feedback Desk',
  accessibilityFeedbackEmail: 'inklusion@testburg.de',
  accessibilityFeedbackPhone: null,
  accessibilityFeedbackAddress: null,
  accessibilityFeedbackUrl: null,
  externalMapsEnabled: false,
  analyticsEnabled: false,
  analyticsProvider: null,
  sessionReplayEnabled: false,
  marketingPixelsEnabled: false,
  customProcessors: [],
  updatedAt: '2026-06-01T00:00:00.000Z',
};

const initialProfileView: LegalProfileView = {
  ...initialProfile,
  updatedAt: new Date(initialProfile.updatedAt),
};

describe('LegalProfileForm', () => {
  it('submits updated fields to saveLegalProfileAction and announces saved status', async () => {
    vi.mocked(saveLegalProfileAction).mockResolvedValue({
      ok: true,
      data: { ...initialProfile, organizationName: 'Stadt Neu-Testburg' },
    });

    render(<LegalProfileForm websiteId="site-1" initialProfile={initialProfileView} />, {
      wrapper: Intl,
    });

    const orgInput = screen.getByLabelText(enLegal.legal.form.fields.organizationName);
    fireEvent.change(orgInput, { target: { value: 'Stadt Neu-Testburg' } });

    fireEvent.click(screen.getByRole('button', { name: enLegal.legal.form.save }));

    await waitFor(() => {
      expect(saveLegalProfileAction).toHaveBeenCalledWith(
        expect.objectContaining({
          websiteId: 'site-1',
          organizationName: 'Stadt Neu-Testburg',
          country: 'DE',
          bundesland: 'DE-BY',
          entityKind: 'public_body',
        }),
      );
    });
    expect(await screen.findByText(enLegal.legal.form.saved)).toBeInTheDocument();
  });

  it('prevents submission and marks organization field invalid when cleared', async () => {
    render(<LegalProfileForm websiteId="site-1" initialProfile={initialProfileView} />, {
      wrapper: Intl,
    });

    const orgInput = screen.getByLabelText(enLegal.legal.form.fields.organizationName);
    fireEvent.change(orgInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: enLegal.legal.form.save }));

    await waitFor(() => {
      expect(orgInput).toHaveAttribute('aria-invalid', 'true');
    });
    expect(saveLegalProfileAction).not.toHaveBeenCalled();
  });

  it('adds and submits custom subprocessors dynamically via LegalProcessorsFieldset', async () => {
    vi.mocked(saveLegalProfileAction).mockResolvedValue({
      ok: true,
      data: {
        ...initialProfile,
        customProcessors: [
          {
            id: 'proc-1',
            name: 'EU Newsletter Relay',
            purpose: 'Citizens bulletin',
            country: 'EU / Germany',
            legalBasis: 'Art. 6(1)(a) DSGVO',
            safeguards: 'Art. 28 AVV',
          },
        ],
      },
    });

    render(<LegalProfileForm websiteId="site-1" initialProfile={initialProfileView} />, {
      wrapper: Intl,
    });

    fireEvent.click(screen.getByRole('button', { name: enLegal.legal.form.addProcessor }));
    fireEvent.change(screen.getByLabelText(enLegal.legal.form.fields.processorName), {
      target: { value: 'EU Newsletter Relay' },
    });
    fireEvent.change(screen.getByLabelText(enLegal.legal.form.fields.processorPurpose), {
      target: { value: 'Citizens bulletin' },
    });
    fireEvent.change(screen.getByLabelText(enLegal.legal.form.fields.processorSafeguards), {
      target: { value: 'Art. 28 AVV' },
    });

    fireEvent.click(screen.getByRole('button', { name: enLegal.legal.form.save }));

    await waitFor(() => {
      expect(saveLegalProfileAction).toHaveBeenCalledWith(
        expect.objectContaining({
          customProcessors: [
            expect.objectContaining({
              name: 'EU Newsletter Relay',
              purpose: 'Citizens bulletin',
              country: enLegal.legal.form.defaults.processorCountry,
              legalBasis: enLegal.legal.form.defaults.processorBasis,
              safeguards: 'Art. 28 AVV',
            }),
          ],
        }),
      );
    });
  });
});
