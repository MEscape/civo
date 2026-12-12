import type { MetadataRoute } from 'next';

import { I18N_CONFIG } from '@i18n';

import { publicEnv } from '@lib/config';
import { toLocalizedPath } from '@lib/seo';
import { stripTrailingSlash } from '@lib/utils';

const PUBLIC_LEGAL_PATHS = [
  '/privacy',
  '/legal-notice',
  '/accessibility',
  '/cookie-policy',
  '/terms',
] as const;

/**
 * Emits crawlable localized URLs for Civo's platform legal and accessibility pages.
 * Private admin routes, auth routes, and unpublished tenant drafts are excluded.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = stripTrailingSlash(publicEnv.NEXT_PUBLIC_APP_URL);

  return PUBLIC_LEGAL_PATHS.flatMap((pathname) => {
    const languages: Record<string, string> = {
      ...Object.fromEntries(
        I18N_CONFIG.locales.map((locale) => [
          locale,
          `${baseUrl}${toLocalizedPath(locale, pathname)}`,
        ]),
      ),
      'x-default': `${baseUrl}${toLocalizedPath(I18N_CONFIG.defaultLocale, pathname)}`,
    };
    return I18N_CONFIG.locales.map((locale) => ({
      url: `${baseUrl}${toLocalizedPath(locale, pathname)}`,
      lastModified: undefined,
      changeFrequency: 'monthly' as const,
      priority: 0.3,
      alternates: { languages },
    }));
  });
}
