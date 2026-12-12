import type { ReactNode } from 'react';

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { legalRoutes } from '@modules/legal';
import { toSnapshotLegal } from '@modules/legal/application/services/snapshot-legal-mapper';
import { PublicLegalDocumentView } from '@modules/legal/presentation/components/public-legal-document-view';
import { PublicSiteLegalFooter } from '@modules/legal/presentation/components/public-site-legal-footer';

import { resolveServerComponents } from '../../../support/server-components';
import { makeStoredLegalProfile, TEST_MUNICIPAL_LEGAL_PROFILE } from '../support/legal-fixtures';

vi.mock('@i18n/server', () => ({ getTranslations: async () => (key: string) => key }));
vi.mock('@i18n', async () => ({
  ...(await vi.importActual<object>('@i18n')),
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe('public site legal views', () => {
  it('renders composed snapshot document sections and site home return link', async () => {
    render(
      await resolveServerComponents(
        await PublicLegalDocumentView({
          locale: 'de',
          siteSlug: 'wuerzburg',
          siteName: 'Stadt Würzburg',
          document: {
            kind: 'privacy',
            title: 'Datenschutzerklärung',
            scopeLabel: 'Freistaat Bayern · DE-BY',
            summary: 'Verantwortlich ist die Stadt Würzburg.',
            sections: [
              {
                id: 'controller',
                heading: '1. Verantwortlicher',
                paragraphs: ['Stadt Würzburg, Rückermainstraße 2'],
              },
            ],
          },
        }),
      ),
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Datenschutzerklärung');
    expect(screen.getByText('Stadt Würzburg, Rückermainstraße 2')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', legalRoutes.publicSite('wuerzburg'));
  });

  it('renders PublicSiteLegalFooter links to all 5 frozen tenant statutory subpaths and includes Cookie Settings when consent banner applies', async () => {
    const legal = toSnapshotLegal({
      profile: makeStoredLegalProfile(TEST_MUNICIPAL_LEGAL_PROFILE),
      pages: [],
      settings: { externalMapsAllowed: false, auditRetentionDays: 365, bookingRetentionDays: 180 },
    });
    render(
      await resolveServerComponents(
        await PublicSiteLegalFooter({ locale: 'de', siteSlug: 'testburg', legal }),
      ),
    );

    const hrefs = screen.getAllByRole('link').map((el) => el.getAttribute('href'));
    expect(hrefs).toEqual([
      legalRoutes.publicDocument('testburg', 'legal-notice'),
      legalRoutes.publicDocument('testburg', 'privacy'),
      legalRoutes.publicDocument('testburg', 'accessibility'),
      legalRoutes.publicDocument('testburg', 'cookie-policy'),
      legalRoutes.publicDocument('testburg', 'terms'),
    ]);

    const consentLegal = toSnapshotLegal({
      profile: makeStoredLegalProfile({ ...TEST_MUNICIPAL_LEGAL_PROFILE, analyticsEnabled: true }),
      pages: [],
      settings: { externalMapsAllowed: false, auditRetentionDays: 365, bookingRetentionDays: 180 },
    });
    const { container } = render(
      await resolveServerComponents(
        await PublicSiteLegalFooter({ locale: 'de', siteSlug: 'testburg', legal: consentLegal }),
      ),
    );
    expect(container.querySelectorAll('a[href*="/cookie-policy"]')).toHaveLength(2);
    expect(container.querySelector('a[href$="/cookie-policy#cookie-settings"]')).not.toBeNull();
  });
});
