import { notFoundError } from '@lib/errors';
import { err, ok, type AppResult } from '@lib/result';
import { DAYS_PER_YEAR, SECONDS_PER_DAY } from '@lib/utils';

import { I18N_ERROR_CODES } from './errors';

const LOCALES = ['en', 'de'] as const;

const ONE_YEAR_IN_SECONDS = SECONDS_PER_DAY * DAYS_PER_YEAR;

export type Locale = (typeof LOCALES)[number];
export type Direction = 'ltr' | 'rtl';

export interface LocaleDefinition {
  readonly label: string;
  readonly direction: Direction;
  readonly openGraphLocale: string;
  readonly htmlLang: string;
}

const LOCALE_DEFINITIONS: Readonly<Record<Locale, LocaleDefinition>> = {
  en: { label: 'English', direction: 'ltr', openGraphLocale: 'en_US', htmlLang: 'en' },
  de: { label: 'Deutsch', direction: 'ltr', openGraphLocale: 'de_DE', htmlLang: 'de' },
};

export const I18N_CONFIG = {
  locales: LOCALES,
  defaultLocale: 'en' satisfies Locale,
  definitions: LOCALE_DEFINITIONS,
  defaultTimeZone: 'Europe/Berlin',
  detection: { enabled: true },
  localeCookieMaxAgeSeconds: ONE_YEAR_IN_SECONDS,
} as const;

const LOCALE_SET: ReadonlySet<string> = new Set(LOCALES);

function unsupportedLocale(): AppResult<Locale> {
  return err(notFoundError(I18N_ERROR_CODES.unsupportedLocale, 'Unsupported locale.'));
}

/**
 * Type guard checking whether an unknown value is an exact supported `Locale`.
 */
export function isLocale(input: unknown): input is Locale {
  return typeof input === 'string' && LOCALE_SET.has(input);
}

/**
 * Strictly validates an exact locale code (e.g., from URL route params).
 */
export function parseLocale(input: unknown): AppResult<Locale> {
  return isLocale(input) ? ok(input) : unsupportedLocale();
}

/**
 * Normalizes a BCP-47 language tag (e.g., "de-DE", "EN_US", "de") into a supported `Locale`.
 * Useful for headers, external user preferences, or query parameters.
 */
export function normalizeLocale(input: unknown): AppResult<Locale> {
  if (typeof input !== 'string') {
    return unsupportedLocale();
  }

  const normalized = input.trim().toLowerCase();
  if (isLocale(normalized)) {
    return ok(normalized);
  }

  const primaryTag = normalized.split(/[-_]/, 1)[0];
  if (primaryTag !== undefined && primaryTag !== normalized && isLocale(primaryTag)) {
    return ok(primaryTag);
  }

  return unsupportedLocale();
}

/**
 * Reading direction of a locale, for the document `dir` attribute.
 */
export function getDirection(locale: Locale): Direction {
  return I18N_CONFIG.definitions[locale].direction;
}

/**
 * Deterministic fallback when a message cannot be resolved at runtime.
 * Shows an unmistakable visual indicator in development and a clean key in production.
 */
export function getMessageFallback(
  { namespace, key }: { readonly namespace?: string | undefined; readonly key: string },
  isDevelopment: boolean,
): string {
  const qualifiedKey = namespace ? `${namespace}.${key}` : key;
  return isDevelopment ? `\u26A0 ${qualifiedKey}` : qualifiedKey;
}
