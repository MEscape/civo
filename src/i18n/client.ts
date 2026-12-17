'use client';

import { useMemo } from 'react';

import { useLocale, useTimeZone } from 'next-intl';

import { createAppFormatters, type AppFormatters } from './formatters';

export {
  NextIntlClientProvider,
  useLocale,
  useMessages,
  useNow,
  useTimeZone,
  useTranslations,
} from 'next-intl';
export type { AbstractIntlMessages, IntlError } from 'next-intl';

/**
 * Locale- and time-zone-bound formatters for Client Components.
 */
export function useAppFormatters(): AppFormatters {
  const locale = useLocale();
  const timeZone = useTimeZone();

  return useMemo(() => createAppFormatters(locale, timeZone), [locale, timeZone]);
}
