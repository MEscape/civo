import { Link } from '@i18n';
import type { Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { legalRoutes } from '../routes';

import type { SnapshotLegal } from '../../application/contracts/legal-snapshot';

interface PublicSiteLegalFooterProps {
  readonly locale: Locale;
  readonly siteSlug: string;
  readonly legal: SnapshotLegal;
}

/** Public site footer rendering immutable snapshot-backed legal links and statutory authority info. */
export async function PublicSiteLegalFooter({
  locale,
  siteSlug,
  legal,
}: PublicSiteLegalFooterProps) {
  const t = await getTranslations({ locale, namespace: 'legal' });
  const { profileSummary } = legal;
  const supervisoryAuthorityName = profileSummary.supervisoryAuthorityName;

  return (
    <footer className="border-t border-border bg-canvas px-4 py-8 text-sm text-copy-muted sm:px-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="font-medium text-copy">
            {profileSummary.organizationName}
            {profileSummary.city
              ? ` · ${[profileSummary.postalCode, profileSummary.city].filter(Boolean).join(' ')}`
              : ''}
          </p>
          <p className="text-xs">
            {t('public.supervisoryLabel')}: {supervisoryAuthorityName}
          </p>
        </div>
        <nav aria-label={t('public.footerHeading')} className="flex flex-wrap gap-4">
          <Link
            href={legalRoutes.publicDocument(siteSlug, 'legal-notice')}
            className="hover:underline"
          >
            {t('public.imprint')}
          </Link>
          <Link href={legalRoutes.publicDocument(siteSlug, 'privacy')} className="hover:underline">
            {t('public.privacy')}
          </Link>
          <Link
            href={legalRoutes.publicDocument(siteSlug, 'accessibility')}
            className="hover:underline"
          >
            {t('public.accessibility')}
          </Link>
          <Link
            href={legalRoutes.publicDocument(siteSlug, 'cookie-policy')}
            className="hover:underline"
          >
            {t('public.cookies')}
          </Link>
          {legal.consentConfig.requiresConsentBanner && (
            <Link
              href={`${legalRoutes.publicDocument(siteSlug, 'cookie-policy')}#cookie-settings`}
              className="hover:underline"
            >
              {t('public.cookieSettings')}
            </Link>
          )}
          <Link href={legalRoutes.publicDocument(siteSlug, 'terms')} className="hover:underline">
            {t('public.terms')}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
