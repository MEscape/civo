import type { Metadata } from 'next';

import { requireLocale } from '@i18n';

import { buildLocalizedMetadata } from '@lib/seo';

import { getPlatformLegalSummary, PlatformLegalPage } from '@/app/_lib/legal-page-frame';

export const instant = false;

interface LegalRouteProps {
  readonly params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: LegalRouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const { title, description } = await getPlatformLegalSummary(locale, 'legal-notice');
  return buildLocalizedMetadata({ locale, pathname: '/legal-notice', title, description });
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
