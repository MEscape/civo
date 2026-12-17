import { isDefined } from '@lib/utils';

import { DEFAULT_RETURN_PATH } from '../routes';

/** Longest `returnTo` a request may carry; also enforced by the action schema. */
export const RETURN_PATH_MAX_LENGTH = 2048;

/**
 * Any origin that cannot be a real one. A path that resolves against it to
 * a DIFFERENT origin was not a plain path (`//evil.example`, `/\evil.example`).
 */
const PLACEHOLDER_ORIGIN = 'https://return-path.invalid';

/**
 * Turns an untrusted `returnTo` into a same-site path or the default.
 * Open-redirect guard: always returns a same-site path without fragment and never throws.
 */
export function resolveReturnPath(raw: string | undefined): string {
  if (!isDefined(raw) || !raw.startsWith('/') || raw.length > RETURN_PATH_MAX_LENGTH) {
    return DEFAULT_RETURN_PATH;
  }

  try {
    const resolved = new URL(raw, PLACEHOLDER_ORIGIN);
    // `/.//evil.example` keeps the origin but normalises to `//evil.example`, which browsers read as another host.
    if (resolved.origin !== PLACEHOLDER_ORIGIN || resolved.pathname.startsWith('//')) {
      return DEFAULT_RETURN_PATH;
    }
    return `${resolved.pathname}${resolved.search}`;
  } catch {
    return DEFAULT_RETURN_PATH;
  }
}
