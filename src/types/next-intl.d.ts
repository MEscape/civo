import type { Locale, MessageCatalog } from '../i18n';

declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: MessageCatalog;
  }
}
