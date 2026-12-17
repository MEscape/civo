import { NextRequest, NextResponse } from 'next/server';

import createMiddleware from 'next-intl/middleware';

import { I18N_ROUTING } from '@i18n';

import { mapTiles } from '@lib/config';
import { serverEnv } from '@lib/config/server';
import { contentSecurityPolicy } from '@lib/security';
import { TENANT_HINT_HEADER, tenantHintFromPathname } from '@lib/tenancy';

const handleI18nRouting = createMiddleware(I18N_ROUTING);

/**
 * Process-wide Content-Security-Policy. Built once at startup from validated runtime
 * configuration (storage endpoints are container-runtime values, not build-time constants).
 */
const CONTENT_SECURITY_POLICY = contentSecurityPolicy({
  isProduction: serverEnv.NODE_ENV === 'production',
  storageUrls: [serverEnv.STORAGE_S3_ENDPOINT, serverEnv.STORAGE_PUBLIC_BASE_URL],
  hasMap: mapTiles() !== null,
});

/** Non-page paths that bypass locale routing while still having internal headers sanitized. */
const NON_LOCALIZED = /^\/api(?:\/|$)/;

/**
 * Builds sanitized request headers with `x-civo-tenant` derived strictly from the pathname.
 * Any client-supplied header value is always overwritten or deleted before reaching routes.
 * This header selects scope only (for platform admins) and never grants authorization.
 */
function buildSanitizedHeaders(request: NextRequest): Headers {
  const headers = new Headers(request.headers);
  const hint = tenantHintFromPathname(request.nextUrl.pathname);
  if (hint === null) {
    headers.delete(TENANT_HINT_HEADER);
  } else {
    headers.set(TENANT_HINT_HEADER, hint);
  }
  return headers;
}

export function proxy(request: NextRequest): NextResponse {
  const headers = buildSanitizedHeaders(request);
  const response = NON_LOCALIZED.test(request.nextUrl.pathname)
    ? NextResponse.next({ request: { headers } })
    : handleI18nRouting(new NextRequest(request, { headers }));
  // Apply CSP to all matched responses, including locale redirects.
  response.headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  return response;
}

export const config = {
  // Always match `/api/*` (even when segments contain dots) so `x-civo-tenant` is always stripped.
  // For page routes, skip Next/Vercel internals and static asset extensions while still matching
  // dynamic or catch-all segments containing dots (e.g. `/de/s/site/report.2026`).
  matcher: [
    '/api/:path*',
    '/((?!_next|_vercel|.*\\.(?:ico|png|jpg|jpeg|gif|webp|avif|svg|woff|woff2|ttf|eot|css|js|map|txt|xml|webmanifest)$).*)',
  ],
};
