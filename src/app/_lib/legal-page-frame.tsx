import { cache, type ReactNode } from 'react';

import {
  composeLocalizedLegalDocument,
  getPlatformLegalDocument,
  type PlatformLegalKey,
} from '@modules/legal';

import { AdminContainer, PageHeading, Section } from '@components/layout/layout-primitives';
import { CookieConsentProvider } from '@components/providers/cookie-consent-provider';
import { CookieConsentBanner } from '@components/shared/cookie-consent.client';
import { DataPanel, DataPanelBody } from '@components/shared/data-panel';
import { Alert, AlertTitle } from '@components/ui/alert';

import type { CookieConsentConfig } from '@hooks/use-cookie-consent';

import { type Locale, Link } from '@i18n';

import { getTranslations } from '@i18n/server';

import { assertNever, cn } from '@lib/utils';

import { toCookieConsentConfig } from './consent-config';

type LegalPathname =
  '/privacy' | '/legal-notice' | '/accessibility' | '/cookie-policy' | '/cookies' | '/terms';

interface LegalSection {
  readonly id?: string;
  readonly title: string;
  readonly paragraphs: readonly string[];
}

interface LegalPageFrameProps {
  readonly locale: Locale;
  readonly currentPathname: LegalPathname;
  readonly title: string;
  readonly description: string;
  readonly scopeLabel?: string;
  readonly isDraft?: boolean;
  readonly showConsentBanner?: boolean;
  readonly consentConfig?: CookieConsentConfig;
  readonly sections: readonly LegalSection[];
  readonly children?: ReactNode;
}

const LEGAL_LINKS = [
  { pathname: '/privacy', key: 'legal.nav.privacy' },
  { pathname: '/legal-notice', key: 'legal.nav.legalNotice' },
  { pathname: '/accessibility', key: 'legal.nav.accessibility' },
  { pathname: '/cookie-policy', key: 'legal.nav.cookiePolicy' },
  { pathname: '/cookies', key: 'legal.nav.cookies' },
  { pathname: '/terms', key: 'legal.nav.terms' },
] as const;

const loadPlatformLegalView = cache((kind: PlatformLegalKey) =>
  getPlatformLegalDocument()
    .execute({ kind })
    .match((view) => view, assertNever),
);

const loadPlatformLegalDocument = cache(async (locale: Locale, kind: PlatformLegalKey) => {
  const view = loadPlatformLegalView(kind);
  const document = await composeLocalizedLegalDocument(kind, view.documentContext, locale);
  return { view, document };
});

/**
 * Shared public SSR shell for legal, privacy, accessibility, and consent pages.
 * Keeps heading hierarchy strict (`<h1>` in PageHeading -> `<h2>` in DataPanel) and renders full
 * localized HTML without streaming.
 */
export async function LegalPageFrame({
  locale,
  currentPathname,
  title,
  description,
  scopeLabel,
  isDraft = true,
  showConsentBanner = false,
  consentConfig,
  sections,
  children,
}: LegalPageFrameProps) {
  const t = await getTranslations({ locale, namespace: 'app' });
  const providerConfig =
    consentConfig === undefined
      ? { scopeKey: 'platform' }
      : { ...consentConfig, scopeKey: consentConfig.scopeKey ?? 'platform' };

  return (
    <CookieConsentProvider config={providerConfig}>
      <main className="flex-1 bg-canvas">
        <Section className="py-10 sm:py-12">
          <AdminContainer className="space-y-6">
            <nav aria-label={t('legal.navLabel')} className="flex flex-wrap gap-2">
              {LEGAL_LINKS.map((item) => {
                const isCurrent = item.pathname === currentPathname;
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
            <PageHeading title={title} description={description} />
            {scopeLabel !== undefined && (
              <p className="text-xs font-medium text-copy-muted">{scopeLabel}</p>
            )}
            {isDraft && (
              <Alert variant="warning">
                <AlertTitle>{t('legal.draftNotice')}</AlertTitle>
              </Alert>
            )}
            <div className="space-y-4">
              {sections.map((section) => (
                <DataPanel key={section.id ?? section.title} title={section.title}>
                  <DataPanelBody className="space-y-3">
                    {section.paragraphs.map((paragraph, index) => (
                      <p
                        key={`${section.id ?? section.title}:${String(index)}`}
                        className="text-sm leading-relaxed text-copy"
                      >
                        {paragraph}
                      </p>
                    ))}
                  </DataPanelBody>
                </DataPanel>
              ))}
              {children}
            </div>
          </AdminContainer>
        </Section>
      </main>
      {showConsentBanner && <CookieConsentBanner />}
    </CookieConsentProvider>
  );
}

/** Returns platform-level consent banner/category configuration derived from runtime flags. */
export function getPlatformConsentUiConfig(): {
  readonly requiresConsentBanner: boolean;
  readonly consentConfig: CookieConsentConfig;
} {
  const { consentConfig } = loadPlatformLegalView('cookie-policy').documentContext.obligations;
  return {
    requiresConsentBanner: consentConfig.requiresConsentBanner,
    consentConfig: toCookieConsentConfig(consentConfig, 'platform'),
  };
}

/** Resolves composed platform legal title and summary for route metadata builders. */
export async function getPlatformLegalSummary(
  locale: Locale,
  kind: PlatformLegalKey,
): Promise<{ readonly title: string; readonly description: string }> {
  const { document } = await loadPlatformLegalDocument(locale, kind);
  return {
    title: document.title,
    description: document.summary,
  };
}

/** Renders a platform statutory page directly from `@modules/legal`'s platform composer. */
export async function PlatformLegalPage({
  locale,
  kind,
  pathname,
  children,
}: {
  readonly locale: Locale;
  readonly kind: PlatformLegalKey;
  readonly pathname: LegalPathname;
  readonly children?: ReactNode;
}) {
  const { view, document } = await loadPlatformLegalDocument(locale, kind);
  const { consentConfig } = view.documentContext.obligations;

  return (
    <LegalPageFrame
      locale={locale}
      currentPathname={pathname}
      title={document.title}
      description={document.summary}
      scopeLabel={document.scopeLabel}
      isDraft={view.isDraft}
      showConsentBanner={consentConfig.requiresConsentBanner}
      consentConfig={toCookieConsentConfig(consentConfig, 'platform')}
      sections={document.sections.map((section) => ({
        id: section.id,
        title: section.heading,
        paragraphs: section.paragraphs,
      }))}
    >
      {children}
    </LegalPageFrame>
  );
}
