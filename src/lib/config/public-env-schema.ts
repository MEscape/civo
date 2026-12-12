import { z } from 'zod';

import { booleanFlag, httpUrl } from './env-primitives';
import { refineEnv, type EnvRule } from './env-rules';

const DEFAULT_PUBLIC_APP_URL = 'http://localhost:3000';
const DEFAULT_MAPBOX_STYLE_URL = 'mapbox://styles/mapbox/light-v11';

/** Only Mapbox-hosted styles: the map must not load a style from an arbitrary address. */
const MAPBOX_STYLE_URL_PATTERN = /^mapbox:\/\/styles\/[\w-]+\/[\w-]+$/;

/**
 * Public configuration.
 *
 * Only values explicitly intended for the client belong here. This file has
 * no server dependency so it can sit in a browser bundle.
 */
const publicEnvBaseSchema = z.object({
  /** Explicit operator approval after documenting a lawful basis; default denies external map requests. */
  NEXT_PUBLIC_EXTERNAL_MAPS_ALLOWED: booleanFlag(false),
  /** Default-off error tracking flag; enabling requires DPO/controller sign-off and PII scrubbing. */
  NEXT_PUBLIC_SENTRY_ENABLED: booleanFlag(false),
  /** Default-off session replay flag; must stay false on municipal/citizen/auth/admin routes. */
  NEXT_PUBLIC_SENTRY_REPLAY_ENABLED: booleanFlag(false),
  /** Default-off product analytics flag; may only run with valid GDPR/TDDDG consent where permitted. */
  NEXT_PUBLIC_POSTHOG_ENABLED: booleanFlag(false),
  /** Default-off autocapture flag; disabled by default to prevent form/DOM PII capture. */
  NEXT_PUBLIC_POSTHOG_AUTOCAPTURE_ENABLED: booleanFlag(false),
  /** Default-off Cloudflare Web Analytics flag; requires controller evaluation before activation. */
  NEXT_PUBLIC_CLOUDFLARE_ANALYTICS_ENABLED: booleanFlag(false),
  /** Origin the app is served from. */
  NEXT_PUBLIC_APP_URL: httpUrl.default(DEFAULT_PUBLIC_APP_URL),

  /**
   * A Mapbox PUBLIC token (`pk.…`), which Mapbox designs to be shipped to the
   * browser and which should be URL-restricted in the Mapbox account. Never
   * put a secret token (`sk.…`) here. Without it the map still works as a
   * list, only the map background is unavailable.
   */
  NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN: z
    .string()
    .regex(/^pk\./, 'Must be a Mapbox public token (pk.…).')
    .optional(),

  NEXT_PUBLIC_MAPBOX_STYLE_URL: z
    .string()
    .regex(MAPBOX_STYLE_URL_PATTERN, 'Must look like mapbox://styles/<owner>/<style>.')
    .default(DEFAULT_MAPBOX_STYLE_URL),
});

type PublicEnvShape = z.infer<typeof publicEnvBaseSchema>;

const publicEnvRules: ReadonlyArray<EnvRule<PublicEnvShape>> = [
  {
    path: 'NEXT_PUBLIC_SENTRY_REPLAY_ENABLED',
    violated: (env) => env.NEXT_PUBLIC_SENTRY_REPLAY_ENABLED && !env.NEXT_PUBLIC_SENTRY_ENABLED,
    message: 'NEXT_PUBLIC_SENTRY_REPLAY_ENABLED requires NEXT_PUBLIC_SENTRY_ENABLED=true.',
  },
  {
    path: 'NEXT_PUBLIC_POSTHOG_AUTOCAPTURE_ENABLED',
    violated: (env) =>
      env.NEXT_PUBLIC_POSTHOG_AUTOCAPTURE_ENABLED && !env.NEXT_PUBLIC_POSTHOG_ENABLED,
    message: 'NEXT_PUBLIC_POSTHOG_AUTOCAPTURE_ENABLED requires NEXT_PUBLIC_POSTHOG_ENABLED=true.',
  },
];

export const publicEnvSchema = publicEnvBaseSchema.superRefine(refineEnv(publicEnvRules));

/** The configuration a Client Component may read. */
export type PublicEnv = z.infer<typeof publicEnvSchema>;
