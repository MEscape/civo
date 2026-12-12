import { CookieConsentPreferencesManager } from '@components/shared/cookie-consent.client';

import { Link, type Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { legalRoutes } from '../routes';

import type { ComposedLegalDocument } from '../documents/legal-document-types';

const BACK_ARROW = '←';

interface PublicLegalDocumentViewProps {
  readonly locale: Locale;
  readonly siteSlug: string;
  readonly siteName: string;
  readonly document: ComposedLegalDocument;
  readonly showConsentPreferences?: boolean | undefined;
}

/** Unauthenticated public statutory document view rendered strictly from frozen release snapshots. */
export async function PublicLegalDocumentView({
  locale,
  siteSlug,
  siteName,
  document,
  showConsentPreferences = false,
}: PublicLegalDocumentViewProps) {
  const t = await getTranslations({ locale, namespace: 'legal' });

  return (
    <article className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
      <header className="space-y-2 border-b border-border pb-6">
        <p className="text-xs font-medium uppercase tracking-wide text-copy-muted">{siteName}</p>
        <h1 className="font-heading text-3xl font-bold text-copy">{document.title}</h1>
        <p className="text-sm text-copy-muted">{document.scopeLabel}</p>
        <p className="text-base text-copy">{document.summary}</p>
      </header>

      <div className="space-y-6">
        {document.sections.map((section) => (
          <section key={section.id} className="space-y-2">
            <h2 className="font-heading text-lg font-semibold text-copy">{section.heading}</h2>
            {section.paragraphs.map((paragraph, index) => (
              <p key={`${section.id}:${String(index)}`} className="leading-relaxed text-copy-muted">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>

      {document.kind === 'cookie-policy' && showConsentPreferences && (
        <div id="cookie-settings">
          <CookieConsentPreferencesManager />
        </div>
      )}

      <footer className="border-t border-border pt-6">
        <Link
          href={legalRoutes.publicSite(siteSlug)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-copy hover:underline"
        >
          <span aria-hidden="true">{BACK_ARROW}</span>
          {t('public.backToSite')}
        </Link>
      </footer>
    </article>
  );
}
