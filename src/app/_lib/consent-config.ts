import type { DerivedConsentConfig, SnapshotLegal } from '@modules/legal';

import type { CookieConsentConfig } from '@hooks/use-cookie-consent';

/** Maps domain-derived legal consent configuration into client consent UI props. */
export function toCookieConsentConfig(
  consentConfig: DerivedConsentConfig,
  scopeKey: string,
): CookieConsentConfig {
  const isEnabled = (key: DerivedConsentConfig['categories'][number]['key']): boolean =>
    consentConfig.categories.some((category) => category.key === key && category.enabled);

  return {
    scopeKey,
    policyHash: consentConfig.consentVersionHash,
    enabledCategories: {
      externalMedia: isEnabled('external_maps'),
      analytics: isEnabled('analytics'),
      telemetryReplay: isEnabled('telemetry_replay'),
      marketing: isEnabled('marketing'),
    },
  };
}

/** Derives site-scoped consent provider and banner settings from a frozen legal snapshot. */
export function resolveSiteConsent(
  legal: SnapshotLegal,
  websiteId: string,
): { readonly requiresConsentBanner: boolean; readonly consentConfig: CookieConsentConfig } {
  return {
    requiresConsentBanner: legal.consentConfig.requiresConsentBanner,
    consentConfig: toCookieConsentConfig(legal.consentConfig, `site:${websiteId}`),
  };
}
