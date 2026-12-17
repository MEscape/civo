import type { Metadata } from 'next';

import { I18N_CONFIG, type Locale } from '@i18n';

import { APP_IDENTITY } from '@lib/config';

import { buildAlternateLanguages } from './build-alternate-languages';
import { toLocalizedPath } from './to-localized-path';

interface LocalizedMetadataOptions {
  readonly locale: Locale;
  /** Locale-free path, e.g. `/privacy`. */
  readonly pathname: string;
  readonly title: string;
  readonly description: string;
  /**
   * Brand name for tenant-owned localized pages (e.g. a published site's legal disclosures).
   * When provided, sets an absolute title and uses this brand for `openGraph.siteName`
   * instead of Civo's platform identity.
   */
  readonly siteName?: string;
}

/** Relative URLs resolve against `metadataBase` set in the root layout. */
export function buildLocalizedMetadata({
  locale,
  pathname,
  title,
  description,
  siteName,
}: LocalizedMetadataOptions): Metadata {
  const canonical = toLocalizedPath(locale, pathname);

  return {
    title: siteName === undefined ? title : { absolute: title },
    description,
    alternates: { canonical, languages: buildAlternateLanguages(pathname) },
    openGraph: {
      type: 'website',
      siteName: siteName ?? APP_IDENTITY.name,
      title,
      description,
      url: canonical,
      locale: I18N_CONFIG.definitions[locale].openGraphLocale,
      alternateLocale: I18N_CONFIG.locales
        .filter((other) => other !== locale)
        .map((other) => I18N_CONFIG.definitions[other].openGraphLocale),
    },
  };
}
