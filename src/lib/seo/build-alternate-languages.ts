import { I18N_CONFIG } from '@i18n';

import { stripTrailingSlash } from '@lib/utils';

import { toLocalizedPath } from './to-localized-path';

/**
 * Builds the `hreflang` map for all configured locales plus `x-default` (the default locale).
 * Pass `baseUrl` when absolute URLs are required (e.g. `sitemap.xml`); omit for relative
 * paths resolved against Next.js `metadataBase`.
 */
export function buildAlternateLanguages(
  pathname: string,
  baseUrl?: string,
): Record<string, string> {
  const prefix = baseUrl === undefined ? '' : stripTrailingSlash(baseUrl);
  return {
    ...Object.fromEntries(
      I18N_CONFIG.locales.map((locale) => [
        locale,
        `${prefix}${toLocalizedPath(locale, pathname)}`,
      ]),
    ),
    'x-default': `${prefix}${toLocalizedPath(I18N_CONFIG.defaultLocale, pathname)}`,
  };
}
