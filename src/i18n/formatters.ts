import {
  formatCalendarDate,
  formatDate,
  formatDateTime,
  formatRelativeTime,
  type DateInput,
} from '@lib/utils/date';
import { formatBytes, formatMoney, formatNumber, formatPercent } from '@lib/utils/number';

import { I18N_CONFIG, type Locale } from './config';

export interface AppFormatters {
  readonly calendarDate: (input: string, options?: Intl.DateTimeFormatOptions) => string;
  readonly date: (input: DateInput, options?: Intl.DateTimeFormatOptions) => string;
  readonly dateTime: (input: DateInput) => string;
  readonly relativeTime: (input: DateInput, now: DateInput) => string;
  readonly number: (value: number, options?: Intl.NumberFormatOptions) => string;
  readonly percent: (ratio: number, fractionDigits?: number) => string;
  readonly money: (minorUnits: number, currency: string) => string;
  readonly bytes: (bytes: number, fractionDigits?: number) => string;
}

/**
 * Locale- and time-zone-bound formatters. Components never pass a locale to
 * `@lib/utils` directly: they obtain these via `getAppFormatters` (`@i18n/server`)
 * or `useAppFormatters` (`@i18n/client`) so every formatted value follows the
 * active request locale.
 */
export function createAppFormatters(locale: Locale, timeZone?: string): AppFormatters {
  const trimmedTimeZone = timeZone?.trim();
  const resolvedTimeZone =
    trimmedTimeZone !== undefined && trimmedTimeZone.length > 0
      ? trimmedTimeZone
      : I18N_CONFIG.defaultTimeZone;

  return {
    calendarDate: (input, options) => formatCalendarDate(input, locale, options),
    date: (input, options) => formatDate(input, locale, resolvedTimeZone, options),
    dateTime: (input) => formatDateTime(input, locale, resolvedTimeZone),
    relativeTime: (input, now) => formatRelativeTime(input, now, locale),
    number: (value, options) => formatNumber(value, locale, options),
    percent: (ratio, fractionDigits) => formatPercent(ratio, locale, fractionDigits),
    money: (minorUnits, currency) => formatMoney(minorUnits, currency, locale),
    bytes: (bytes, fractionDigits) => formatBytes(bytes, locale, fractionDigits),
  };
}
