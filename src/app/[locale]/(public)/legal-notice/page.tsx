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
  const { document } = await loadPlatformLegalDocument(locale, 'legal-notice');
  return buildLocalizedMetadata({
    locale,
    pathname: '/legal-notice',
    title: document.title,
    description: document.summary,
  });
}

export default async function LegalNoticePage({ params }: LegalRouteProps) {
  return (
    <PlatformLegalPage
      locale={requireLocale((await params).locale)}
      kind="legal-notice"
      pathname="/legal-notice"
    />
  );
}
