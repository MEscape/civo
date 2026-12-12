import type { getAppFormatters, getTranslations } from '@i18n/server';

/** The `legal` translator a Server Component gets from `getTranslations('legal')`. */
export type LegalTranslator = Awaited<ReturnType<typeof getTranslations<'legal'>>>;

/** The locale-aware formatters a Server Component gets from `getAppFormatters()`. */
export type AppFormatters = Awaited<ReturnType<typeof getAppFormatters>>;
