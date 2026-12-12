import type { Metadata } from 'next';

import { BOOKING_MANAGE_PARAM } from '@modules/booking/client';
import { renderPublishedSitePage } from '@modules/component-platform';
import { PublicLegalDocumentView, PublicSiteLegalFooter } from '@modules/legal';
import { legalRoutes } from '@modules/legal/client';
import { restorePublishedMaps } from '@modules/map';
import { releaseRoutes } from '@modules/release/client';
import { restoreStoredWebsiteTheme, ThemeProvider } from '@modules/website';

import { PoweredBy } from '@components/brand/powered-by';
import { CookieConsentProvider } from '@components/providers/cookie-consent-provider';
import { CookieConsentBanner } from '@components/shared/cookie-consent.client';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildContentMetadata, buildLocalizedMetadata } from '@lib/seo';

import { resolveSiteConsent } from '@/app/_lib/consent-config';

import {
  loadPublishedLegalDocument,
  loadPublishedPage,
  redirectToBooking,
  toPublishedPath,
} from './published-page';

interface RouteProps {
  readonly params: Promise<{ locale: string; siteSlug: string; path?: string[] }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Blocking on purpose: the response is the complete page. A streamed page
 * arrives as hidden segments that only inline scripts reveal, so a visitor
 * without JavaScript would get an empty document. There is no `loading.tsx`
 * here or in `(public)` for the same reason.
 */
export const instant = false;

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { locale: rawLocale, siteSlug, path } = await params;
  const locale = requireLocale(rawLocale);
  const pagePath = toPublishedPath(path);
  const loaded = await loadPublishedPage(siteSlug, pagePath);

  if (loaded.kind === 'legal') {
    const doc = await loadPublishedLegalDocument(loaded.legal, loaded.documentKind, locale);
    const title = `${doc.title} | ${loaded.snapshot.website.name}`;
    const metadata = buildLocalizedMetadata({
      locale,
      pathname: legalRoutes.publicDocument(siteSlug, loaded.documentKind),
      title,
      description: doc.summary,
    });
    return {
      ...metadata,
      title: { absolute: title },
      openGraph: { ...metadata.openGraph, siteName: loaded.snapshot.website.name },
    };
  }

  return buildContentMetadata({
    pathname: releaseRoutes.publicSite(siteSlug, pagePath),
    title: `${loaded.page.title} | ${loaded.snapshot.website.name}`,
    description: loaded.snapshot.website.description ?? loaded.snapshot.website.name,
    siteName: loaded.snapshot.website.name,
  });
}

export default async function PublishedSitePage({ params, searchParams }: RouteProps) {
  const { siteSlug, path, locale: rawLocale } = await params;
  const locale = requireLocale(rawLocale);
  const currentPath = toPublishedPath(path);
  const [loaded, app, query] = await Promise.all([
    loadPublishedPage(siteSlug, currentPath),
    getTranslations({ locale, namespace: 'app' }),
    searchParams,
  ]);
  const reference = query[BOOKING_MANAGE_PARAM];
  if (loaded.kind === 'page' && typeof reference === 'string' && reference !== '') {
    redirectToBooking(loaded.snapshot, locale, { siteSlug, currentPath, reference });
  }

  const { consentConfig, requiresConsentBanner } = resolveSiteConsent(
    loaded.legal,
    loaded.snapshot.website.id,
  );
  const body =
    loaded.kind === 'legal' ? (
      <main className="flex-1">
        <PublicLegalDocumentView
          locale={locale}
          siteSlug={siteSlug}
          siteName={loaded.snapshot.website.name}
          document={await loadPublishedLegalDocument(loaded.legal, loaded.documentKind, locale)}
          showConsentPreferences={requiresConsentBanner}
        />
      </main>
    ) : (
      <div className="flex-1">
        {renderPublishedSitePage(loaded.config.children, {
          mode: 'published',
          websiteId: loaded.snapshot.website.id,
          publishedMaps: restorePublishedMaps(loaded.snapshot.maps),
          externalMapsEnabled: loaded.legal.documentContext.profile.externalMapsEnabled,
        })}
      </div>
    );

  return (
    <CookieConsentProvider config={consentConfig}>
      <ThemeProvider
        theme={restoreStoredWebsiteTheme(loaded.snapshot.theme)}
        className="flex min-h-dvh flex-col"
      >
        {body}
        <PublicSiteLegalFooter locale={locale} siteSlug={siteSlug} legal={loaded.legal} />
        {/* The municipality's own logo is the site's; this is only who built it. */}
        <PoweredBy label={app('brand.poweredBy')} className="flex justify-center px-4 py-6" />
        {requiresConsentBanner && (
          <CookieConsentBanner
            preferencesHref={legalRoutes.publicDocument(siteSlug, 'cookie-policy')}
          />
        )}
      </ThemeProvider>
    </CookieConsentProvider>
  );
}
