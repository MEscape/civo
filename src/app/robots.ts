import type { MetadataRoute } from 'next';

import { authRoutes } from '@modules/auth/client';
import { bookingRoutes } from '@modules/booking/client';
import { websiteRoutes } from '@modules/website/client';

import { I18N_CONFIG } from '@i18n';

import { publicEnv } from '@lib/config';
import { toLocalizedPath } from '@lib/seo';
import { stripTrailingSlash } from '@lib/utils';

/**
 * Crawlers may read the public pages and the published sites. The admin
 * area, booking admin workspaces, and authentication/token flows are excluded
 * here as well as marked `noindex`, so they are not even fetched. Paths come
 * from the modules' browser-safe route tables, so a moved route stays excluded.
 */
const PRIVATE_PATHNAMES = [
  websiteRoutes.list(),
  bookingRoutes.workspaces(),
  authRoutes.profile(),
  authRoutes.signIn(),
  authRoutes.forgotPassword(),
  authRoutes.resetPassword(),
  authRoutes.acceptInvitation(),
  authRoutes.emailVerified(),
] as const;

export default function robots(): MetadataRoute.Robots {
  const baseUrl = stripTrailingSlash(publicEnv.NEXT_PUBLIC_APP_URL);
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        ...I18N_CONFIG.locales.flatMap((locale) =>
          PRIVATE_PATHNAMES.map((pathname) => toLocalizedPath(locale, pathname)),
        ),
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
