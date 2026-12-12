/**
 * Route sensitivity classifications for telemetry, analytics, and session-replay gating.
 *
 * Conservative defaults apply across the entire platform: optional analytics are only
 * permissible on explicit public platform / legal routes when consent and feature flags
 * are active. Citizen booking flows, municipal public portals, auth screens, admin workspaces,
 * and internal API routes deny optional tracking regardless of consent.
 */
export type RouteSensitivity =
  | 'public_marketing'
  | 'public_municipal_content'
  | 'citizen_booking'
  | 'auth_account'
  | 'protected_admin'
  | 'api_internal';

// Kept local intentionally: `src/lib/*` cannot import `@i18n` under `architecture/layer-imports`.
const LOCALE_SEGMENTS = new Set(['de', 'en']);
const API_SEGMENTS = new Set(['api', 'trpc']);
const ADMIN_SEGMENTS = new Set(['websites', 'bookings']);
const AUTH_SEGMENTS = new Set([
  'sign-in',
  'forgot-password',
  'reset-password',
  'accept-invitation',
  'email-verified',
  'profile',
]);
const MARKETING_SEGMENTS = new Set([
  'privacy',
  'legal-notice',
  'accessibility',
  'cookies',
  'cookie-policy',
  'terms',
]);
const CITIZEN_BOOKING_SEGMENTS = new Set([
  'booking',
  'bookings',
  'book',
  'appointments',
  'termine',
  'termin',
  'terminbuchung',
  'buchung',
  'buchungen',
]);

function splitUrlParts(rawPathname: string): {
  readonly cleanPath: string;
  readonly queryPart: string;
} {
  const queryIndex = rawPathname.indexOf('?');
  const beforeQuery = queryIndex === -1 ? rawPathname : rawPathname.slice(0, queryIndex);
  const hashIndex = beforeQuery.indexOf('#');
  const cleanPath = hashIndex === -1 ? beforeQuery : beforeQuery.slice(0, hashIndex);

  if (queryIndex === -1) {
    return { cleanPath, queryPart: '' };
  }

  const afterQuery = rawPathname.slice(queryIndex + 1);
  const queryHashIndex = afterQuery.indexOf('#');
  const queryPart = queryHashIndex === -1 ? afterQuery : afterQuery.slice(0, queryHashIndex);
  return { cleanPath, queryPart };
}

const HEAD_RULES: ReadonlyArray<readonly [ReadonlySet<string>, RouteSensitivity]> = [
  [API_SEGMENTS, 'api_internal'],
  [ADMIN_SEGMENTS, 'protected_admin'],
  [AUTH_SEGMENTS, 'auth_account'],
  [MARKETING_SEGMENTS, 'public_marketing'],
  [CITIZEN_BOOKING_SEGMENTS, 'citizen_booking'],
];

function classifySubsite(routeSegments: readonly string[], queryPart: string): RouteSensitivity {
  const hasBookingParam = /(?:^|&)(?:manage|bookingtoken)=/.test(queryPart);
  const hasBookingSegment = routeSegments
    .slice(2)
    .some((segment) => CITIZEN_BOOKING_SEGMENTS.has(segment));
  return hasBookingParam || hasBookingSegment ? 'citizen_booking' : 'public_municipal_content';
}

/** Classifies a URL path (and optional query string) by GDPR/TDDDG tracking sensitivity. */
export function classifyRouteSensitivity(rawPathname: string): RouteSensitivity {
  const { cleanPath, queryPart } = splitUrlParts(rawPathname);
  const normalizedQuery = queryPart.toLowerCase();
  const segments = cleanPath
    .split('/')
    .filter((segment) => segment !== '')
    .map((segment) => segment.toLowerCase());
  const firstSegment = segments[0];

  if (firstSegment !== undefined && API_SEGMENTS.has(firstSegment)) {
    return 'api_internal';
  }

  const routeSegments =
    firstSegment !== undefined && LOCALE_SEGMENTS.has(firstSegment) ? segments.slice(1) : segments;
  const head = routeSegments[0];

  if (head === undefined) {
    return 'public_marketing';
  }
  if (head === 's') {
    return classifySubsite(routeSegments, normalizedQuery);
  }
  const matched = HEAD_RULES.find(([set]) => set.has(head));
  return matched ? matched[1] : 'public_municipal_content';
}

/** Optional product analytics are allowed solely on public platform/legal pages. */
export function allowsOptionalAnalyticsOnRoute(pathname: string): boolean {
  return classifyRouteSensitivity(pathname) === 'public_marketing';
}

/**
 * Session replay stays strictly disabled platform-wide to prevent DOM capture of citizen,
 * authentication, municipal, and administrative content.
 */
export function allowsSessionReplayOnRoute(_pathname: string): boolean {
  return false;
}
