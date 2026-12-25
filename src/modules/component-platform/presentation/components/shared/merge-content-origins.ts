import type { ContentOrigin } from '../../../application/contracts/content-views';

/**
 * Merges origins across multiple dataset loads in a single block (dashboards,
 * multi-layer maps). Any sample origin wins so editors know placeholders are
 * shown; live origins combine their provenance and rejected counts.
 */
export function mergeContentOrigins(origins: readonly ContentOrigin[]): ContentOrigin {
  const sample = origins.find((origin) => origin.kind === 'sample');
  if (sample !== undefined) {
    return sample;
  }
  const live = origins.filter((origin) => origin.kind === 'live');
  return live.length === 0
    ? { kind: 'unbound' }
    : {
        kind: 'live',
        sources: live.flatMap((origin) => origin.sources),
        rejected: live.reduce((sum, origin) => sum + origin.rejected, 0),
      };
}
