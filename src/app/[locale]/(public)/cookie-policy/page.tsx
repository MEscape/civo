import type { Metadata } from 'next';

import { CookieConsentPreferencesManager } from '@components/shared/cookie-consent.client';

import { requireLocale } from '@i18n';

import { buildLocalizedMetadata } from '@lib/seo';

import {
  getPlatformConsentUiConfig,
  getPlatformLegalSummary,
  PlatformLegalPage,
} from '@/app/_lib/legal-page-frame';

export const instant = false;

interface LegalRouteProps {
  readonly params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: LegalRouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const { title, description } = await getPlatformLegalSummary(locale, 'cookie-policy');
  return buildLocalizedMetadata({ locale, pathname: '/cookie-policy', title, description });
}

export default async function CookiePolicyPage({ params }: LegalRouteProps) {
  const { consentConfig } = getPlatformConsentUiConfig();
  return (
    <PlatformLegalPage
      locale={requireLocale((await params).locale)}
      kind="cookie-policy"
      pathname="/cookie-policy"
    >
      <div id="cookie-settings">
        <CookieConsentPreferencesManager consentConfig={consentConfig} />
      </div>
    </PlatformLegalPage>
  );
}
