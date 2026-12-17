import type { Metadata } from 'next';

import { requireLocale } from '@i18n';

import { buildLocalizedMetadata } from '@lib/seo';

import { loadPlatformLegalDocument, PlatformLegalPage } from '@/app/_components/legal-page-frame';

export const instant = false;

interface LegalRouteProps {
  readonly params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: LegalRouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const { document } = await loadPlatformLegalDocument(locale, 'cookie-policy');
  return buildLocalizedMetadata({
    locale,
    pathname: '/cookie-policy',
    title: document.title,
    description: document.summary,
  });
}

export default async function CookiePolicyPage({ params }: LegalRouteProps) {
  return (
    <PlatformLegalPage
      locale={requireLocale((await params).locale)}
      kind="cookie-policy"
      pathname="/cookie-policy"
      showConsentPreferences
    />
  );
}
