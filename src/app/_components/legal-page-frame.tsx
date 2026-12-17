import { cache } from 'react';

import {
  composeLocalizedLegalDocument,
  getPlatformLegalDocument,
  type PlatformLegalKey,
} from '@modules/legal';

import { AdminContainer, PageHeading, Section } from '@components/layout/layout-primitives';
import { CookieConsentProvider } from '@components/providers/cookie-consent-provider';
import {
  CookieConsentBanner,
  CookieConsentPreferencesManager,
} from '@components/shared/cookie-consent.client';
import { DataPanel, DataPanelBody } from '@components/shared/data-panel';
import { Alert, AlertTitle } from '@components/ui/alert';

import { Link, type Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { assertNever, cn } from '@lib/utils';

import { toCookieConsentConfig } from '../_lib/consent-config';

const LEGAL_LINKS = [
  { pathname: '/privacy', key: 'legal.nav.privacy' },
  { pathname: '/legal-notice', key: 'legal.nav.legalNotice' },
  { pathname: '/accessibility', key: 'legal.nav.accessibility' },
  { pathname: '/cookie-policy', key: 'legal.nav.cookiePolicy' },
  { pathname: '/terms', key: 'legal.nav.terms' },
] as const;

export type PlatformLegalPathname = (typeof LEGAL_LINKS)[number]['pathname'];

const loadPlatformLegalView = cache((kind: PlatformLegalKey) =>
  getPlatformLegalDocument()
    .execute({ kind })
    .match((view) => view, assertNever),
);

export const loadPlatformLegalDocument = cache(async (locale: Locale, kind: PlatformLegalKey) => {
  const view = loadPlatformLegalView(kind);
  const document = await composeLocalizedLegalDocument(kind, view.documentContext, locale);
  return { view, document };
});

/**
 * Shared public SSR page for platform statutory disclosures (privacy, legal notice,
 * accessibility, cookie policy, terms). Preserves a strict heading hierarchy
 * (`<h1>` in PageHeading -> `<h2>` in DataPanel) and renders complete HTML without streaming.
 */
export async function PlatformLegalPage({
  locale,
  kind,
  pathname,
  showConsentPreferences = false,
}: {
  readonly locale: Locale;
  readonly kind: PlatformLegalKey;
  readonly pathname: PlatformLegalPathname;
  readonly showConsentPreferences?: boolean;
}) {
  const [{ view, document }, t] = await Promise.all([
    loadPlatformLegalDocument(locale, kind),
    getTranslations({ locale, namespace: 'app' }),
  ]);
  const { consentConfig: derivedConsent } = view.documentContext.obligations;
  const consentConfig = toCookieConsentConfig(derivedConsent, 'platform');

  return (
    <CookieConsentProvider config={consentConfig}>
      <main className="flex-1 bg-canvas">
        <Section className="py-10 sm:py-12">
          <AdminContainer className="space-y-6">
            <nav aria-label={t('legal.navLabel')} className="flex flex-wrap gap-2">
              {LEGAL_LINKS.map((item) => {
                const isCurrent = item.pathname === pathname;
                return (
                  <Link
                    key={item.pathname}
                    href={item.pathname}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={cn(
                      'inline-flex items-center rounded-token border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
                      isCurrent
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-surface text-copy hover:bg-canvas',
                    )}
                  >
                    {t(item.key)}
                  </Link>
                );
              })}
            </nav>
            <PageHeading title={document.title} description={document.summary} />
            {Boolean(document.scopeLabel) && (
              <p className="text-xs font-medium text-copy-muted">{document.scopeLabel}</p>
            )}
            {view.isDraft && (
              <Alert variant="warning">
                <AlertTitle>{t('legal.draftNotice')}</AlertTitle>
              </Alert>
            )}
            <div className="space-y-4">
              {document.sections.map((section) => (
                <DataPanel key={section.id} title={section.heading}>
                  <DataPanelBody className="space-y-3">
                    {section.paragraphs.map((paragraph, index) => (
                      <p
                        key={`${section.id}:${String(index)}`}
                        className="text-sm leading-relaxed text-copy"
                      >
                        {paragraph}
                      </p>
                    ))}
                  </DataPanelBody>
                </DataPanel>
              ))}
              {showConsentPreferences && (
                <div id="cookie-settings">
                  <CookieConsentPreferencesManager consentConfig={consentConfig} />
                </div>
              )}
            </div>
          </AdminContainer>
        </Section>
      </main>
      {derivedConsent.requiresConsentBanner && <CookieConsentBanner />}
    </CookieConsentProvider>
  );
}
