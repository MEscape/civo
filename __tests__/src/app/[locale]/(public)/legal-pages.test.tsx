import type { ReactNode } from 'react';

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { composeLocalizedLegalDocument, getPlatformLegalDocument } from '@modules/legal';

import { createAppFormatters } from '@i18n/formatters/app-formatters';

import AccessibilityPage, {
  generateMetadata as generateAccessibilityMetadata,
} from '@/app/[locale]/(public)/accessibility/page';
import CookiePolicyPage, {
  generateMetadata as generateCookiePolicyMetadata,
} from '@/app/[locale]/(public)/cookie-policy/page';
import CookiesPage, {
  generateMetadata as generateCookiesMetadata,
} from '@/app/[locale]/(public)/cookies/page';
import LegalNoticePage, {
  generateMetadata as generateLegalNoticeMetadata,
} from '@/app/[locale]/(public)/legal-notice/page';
import PrivacyPage, {
  generateMetadata as generatePrivacyMetadata,
} from '@/app/[locale]/(public)/privacy/page';
import TermsPage, {
  generateMetadata as generateTermsMetadata,
} from '@/app/[locale]/(public)/terms/page';
import { LegalPageFrame } from '@/app/_lib/legal-page-frame';

import { resolveServerComponents } from '../../../support/server-components';

vi.mock('@i18n/server', () => ({
  getTranslations: async () => (key: string) => key,
  getAppFormatters: async () => createAppFormatters('de'),
}));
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
vi.mock('@components/providers/i18n-provider', () => ({
  I18nProvider: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@components/shared/cookie-consent.client', () => ({
  CookieConsentBanner: () => <div data-testid="cookie-banner" />,
  CookieConsentPreferencesManager: () => <div data-testid="cookie-prefs" />,
}));

const params = Promise.resolve({ locale: 'de' });

async function expectedTitle(
  kind: 'privacy' | 'legal-notice' | 'accessibility' | 'cookie-policy' | 'terms',
): Promise<string> {
  const res = getPlatformLegalDocument().execute({ kind });
  if (res.isErr()) {
    throw new Error('Expected platform document');
  }
  const doc = await composeLocalizedLegalDocument(kind, res.value.documentContext, 'de');
  return doc.title;
}

describe('public legal and accessibility routes', () => {
  it('renders PrivacyPage and builds dynamic localized metadata', async () => {
    const title = await expectedTitle('privacy');
    const metadata = await generatePrivacyMetadata({ params });
    expect(metadata).toMatchObject({
      title,
      alternates: { canonical: expect.stringContaining('/de/privacy') },
    });

    render(await resolveServerComponents(await PrivacyPage({ params })));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title);
    expect(screen.getByRole('navigation', { name: 'legal.navLabel' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'legal.nav.privacy' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'legal.nav.legalNotice' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(screen.queryByTestId('cookie-banner')).not.toBeInTheDocument();
  });

  it('renders LegalNoticePage and builds localized metadata', async () => {
    const title = await expectedTitle('legal-notice');
    const metadata = await generateLegalNoticeMetadata({ params });
    expect(metadata).toMatchObject({
      title,
      alternates: { canonical: expect.stringContaining('/de/legal-notice') },
    });

    render(await resolveServerComponents(await LegalNoticePage({ params })));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title);
    expect(screen.getByRole('link', { name: 'legal.nav.legalNotice' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('renders AccessibilityPage and builds localized metadata', async () => {
    const title = await expectedTitle('accessibility');
    const metadata = await generateAccessibilityMetadata({ params });
    expect(metadata).toMatchObject({
      title,
      alternates: { canonical: expect.stringContaining('/de/accessibility') },
    });

    render(await resolveServerComponents(await AccessibilityPage({ params })));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title);
    expect(screen.getByRole('link', { name: 'legal.nav.accessibility' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('renders CookiePolicyPage and CookiesPage with preferences manager and localized metadata', async () => {
    const title = await expectedTitle('cookie-policy');
    const policyMeta = await generateCookiePolicyMetadata({ params });
    expect(policyMeta).toMatchObject({
      title,
      alternates: { canonical: expect.stringContaining('/de/cookie-policy') },
    });

    render(await resolveServerComponents(await CookiePolicyPage({ params })));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title);
    expect(screen.getByTestId('cookie-prefs')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'legal.nav.cookiePolicy' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const cookiesMeta = await generateCookiesMetadata({ params });
    expect(cookiesMeta).toMatchObject({
      title,
      alternates: { canonical: expect.stringContaining('/de/cookie-policy') },
    });
    const { container } = render(await resolveServerComponents(await CookiesPage({ params })));
    expect(container.querySelector('[aria-current="page"]')).toHaveAttribute('href', '/cookies');
    expect(container.querySelector('#cookie-settings')).not.toBeNull();
  });

  it('renders TermsPage and builds localized metadata', async () => {
    const title = await expectedTitle('terms');
    const metadata = await generateTermsMetadata({ params });
    expect(metadata).toMatchObject({
      title,
      alternates: { canonical: expect.stringContaining('/de/terms') },
    });

    render(await resolveServerComponents(await TermsPage({ params })));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title);
    expect(screen.getByRole('link', { name: 'legal.nav.terms' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('renders CookieConsentBanner in LegalPageFrame only when showConsentBanner is enabled', async () => {
    render(
      await LegalPageFrame({
        locale: 'de',
        currentPathname: '/privacy',
        title: 'Test Privacy',
        description: 'Summary',
        showConsentBanner: true,
        consentConfig: { policyHash: 'hash-1', enabledCategories: { analytics: true } },
        sections: [],
      }),
    );
    expect(screen.getByTestId('cookie-banner')).toBeInTheDocument();
  });
});
