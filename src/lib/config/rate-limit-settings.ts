import { nonEmpty } from './env-primitives';
import { effectiveClientAddress, effectiveSecret } from './rate-limit-env-schema';

import type {
  ClientAddressSettings,
  ClientAddressSourceName,
  RateLimitEnv,
} from './rate-limit-env-schema';

export type { ClientAddressSettings, ClientAddressSourceName };

/** What the limiter is built from: off, or the shared store and how to key and read clients. */
export type RateLimitSettings =
  | {
      /** `RATE_LIMIT_ENABLED=false`: nothing is counted and no store is reached. */
      readonly enabled: false;
    }
  | {
      readonly enabled: true;
      readonly restUrl: string;
      readonly restToken: string;
      readonly keySecret: string;
      readonly timeoutMs: number;
      readonly clientAddress: ClientAddressSettings;
    };

/**
 * The settings the limiter is built from. `env` is the validated server configuration: the rules
 * in `rate-limit-env-schema.ts` have already refused every combination this cannot build from, at
 * startup, so the only failure left here is a narrowing the types cannot see.
 */
export function resolveRateLimitSettings(env: RateLimitEnv): RateLimitSettings {
  if (!env.RATE_LIMIT_ENABLED) {
    return { enabled: false };
  }

  const restUrl = nonEmpty(env.UPSTASH_REDIS_REST_URL);
  const restToken = nonEmpty(env.UPSTASH_REDIS_REST_TOKEN);
  const keySecret = effectiveSecret(env);
  const clientAddress = effectiveClientAddress(env);
  if (
    restUrl === undefined ||
    restToken === undefined ||
    keySecret === undefined ||
    clientAddress === undefined
  ) {
    throw new Error(
      'Invalid rate-limit configuration: Upstash URL, token, secret or client address source missing.',
    );
  }
  return {
    enabled: true,
    restUrl,
    restToken,
    keySecret,
    timeoutMs: env.RATE_LIMIT_TIMEOUT_MS,
    clientAddress,
  };
}
