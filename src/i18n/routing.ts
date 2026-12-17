import { notFound } from 'next/navigation';

import { createNavigation } from 'next-intl/navigation';
import { defineRouting } from 'next-intl/routing';

import { I18N_CONFIG, isLocale, type Locale } from './config';

export const I18N_ROUTING = defineRouting({
  locales: I18N_CONFIG.locales,
  defaultLocale: I18N_CONFIG.defaultLocale,
  localePrefix: 'always',
  localeDetection: I18N_CONFIG.detection.enabled,
  localeCookie: {
    maxAge: I18N_CONFIG.localeCookieMaxAgeSeconds,
    sameSite: 'lax',
  },
  alternateLinks: false,
});

export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(I18N_ROUTING);

/**
 * Validates a route locale parameter or triggers Next.js `notFound()`.
 */
export function requireLocale(rawLocale: string): Locale {
  if (!isLocale(rawLocale)) {
    notFound();
  }
  return rawLocale;
}
