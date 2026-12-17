import 'server-only';

import { revalidatePath } from 'next/cache';

import { getLocale, getTimeZone } from 'next-intl/server';

import { I18N_CONFIG } from './config';
import { createAppFormatters, type AppFormatters } from './formatters';
import { getPathname } from './routing';

export {
  getLocale,
  getMessages,
  getNow,
  getTimeZone,
  getTranslations,
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- re-exported until the layout moves to next/root-params
  setRequestLocale,
} from 'next-intl/server';
export { requireLocale } from './routing';

/**
 * Locale- and time-zone-bound formatters for Server Components.
 */
export async function getAppFormatters(): Promise<AppFormatters> {
  const [locale, timeZone] = await Promise.all([getLocale(), getTimeZone()]);
  return createAppFormatters(locale, timeZone);
}

/**
 * Revalidates a concrete unprefixed pathname across every configured locale.
 * Passing `'layout'` also invalidates nested routes beneath the pathname.
 */
export function revalidateLocalizedPath(pathname: string, type?: 'layout' | 'page'): void {
  for (const locale of I18N_CONFIG.locales) {
    const localized = getPathname({ locale, href: pathname });
    // Explicit branch preserves compatibility with `exactOptionalPropertyTypes`.
    if (type === undefined) {
      revalidatePath(localized);
    } else {
      revalidatePath(localized, type);
    }
  }
}
