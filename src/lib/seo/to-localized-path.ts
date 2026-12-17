import type { Locale } from '@i18n';

import { stripTrailingSlash } from '@lib/utils';

/**
 * Prefixes a locale-free pathname with `/${locale}` and strips trailing slashes.
 * Examples: `('de', '/') -> '/de'`, `('de', '/privacy/') -> '/de/privacy'`.
 */
export function toLocalizedPath(locale: Locale, pathname: string): string {
  const trimmed = stripTrailingSlash(pathname);
  if (trimmed === '') {
    return `/${locale}`;
  }
  return trimmed.startsWith('/') ? `/${locale}${trimmed}` : `/${locale}/${trimmed}`;
}
