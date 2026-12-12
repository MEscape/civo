import { allowsOptionalAnalyticsOnRoute } from './route-sensitivity';

import type { ConsentRecord } from './consent';

/** Runtime gate for optional product analytics (`@keep` prepared consent boundary for analytics integration). */
export function canLoadAnalytics(options: {
  readonly consent: ConsentRecord | null;
  readonly pathname: string;
  readonly enabled: boolean;
}): boolean {
  return (
    options.enabled &&
    options.consent?.categories.analytics === true &&
    allowsOptionalAnalyticsOnRoute(options.pathname)
  );
}

/** Runtime gate for optional external map tiles and geocoding. */
export function canLoadExternalMaps(options: {
  readonly consent: ConsentRecord | null;
  readonly enabled: boolean;
}): boolean {
  return options.enabled && options.consent?.categories.externalMedia === true;
}
