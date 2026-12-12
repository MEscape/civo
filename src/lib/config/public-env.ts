import { parseEnv } from './parse-env';
import { publicEnvSchema, type PublicEnv } from './public-env-schema';

/**
 * The configuration safe to reach from Client Components. Each variable is
 * named literally because the bundler inlines `process.env.NEXT_PUBLIC_*`
 * per reference; reading the whole object would be empty in the browser.
 *
 * Secrets live in `./server` instead, which refuses to enter a client bundle.
 */
export const publicEnv: PublicEnv = parseEnv('public', publicEnvSchema, {
  NEXT_PUBLIC_EXTERNAL_MAPS_ALLOWED: process.env['NEXT_PUBLIC_EXTERNAL_MAPS_ALLOWED'],
  NEXT_PUBLIC_SENTRY_ENABLED: process.env['NEXT_PUBLIC_SENTRY_ENABLED'],
  NEXT_PUBLIC_SENTRY_REPLAY_ENABLED: process.env['NEXT_PUBLIC_SENTRY_REPLAY_ENABLED'],
  NEXT_PUBLIC_POSTHOG_ENABLED: process.env['NEXT_PUBLIC_POSTHOG_ENABLED'],
  NEXT_PUBLIC_POSTHOG_AUTOCAPTURE_ENABLED: process.env['NEXT_PUBLIC_POSTHOG_AUTOCAPTURE_ENABLED'],
  NEXT_PUBLIC_CLOUDFLARE_ANALYTICS_ENABLED: process.env['NEXT_PUBLIC_CLOUDFLARE_ANALYTICS_ENABLED'],
  NEXT_PUBLIC_APP_URL: process.env['NEXT_PUBLIC_APP_URL'],
  NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN: process.env['NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN'],
  NEXT_PUBLIC_MAPBOX_STYLE_URL: process.env['NEXT_PUBLIC_MAPBOX_STYLE_URL'],
});
