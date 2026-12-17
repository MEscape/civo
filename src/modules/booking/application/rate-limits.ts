import type { RateLimitPolicy } from '@lib/rate-limit';
import { SECONDS_PER_MINUTE } from '@lib/utils';

/** Hold rate-limit window; matches `HOLD_MINUTES` in `booking-limits.ts`. */
const HOLD_WINDOW_MINUTES = 10;

/**
 * Per-client public booking budgets and per-actor authenticated write budgets.
 *
 * `holdClient` denies unresolved client addresses so an uncountable visitor cannot exhaust
 * `MAX_LIVE_HOLDS_PER_WEBSITE` for all other citizens. Other public routes skip unresolved
 * addresses because they either do not reserve capacity (`searchClient`) or require possessing
 * a booking capability (`holdId`, or `reference + email`).
 */
export const BOOKING_RATE_LIMITS = {
  searchClient: {
    id: 'booking.search-client',
    limit: 120,
    windowSeconds: SECONDS_PER_MINUTE,
    // @fail-open reading free times reserves nothing
    onBackendFailure: 'allow',
    onUnresolvedClient: 'skip',
  },
  holdClient: {
    id: 'booking.hold-client',
    limit: 10,
    windowSeconds: HOLD_WINDOW_MINUTES * SECONDS_PER_MINUTE,
    // @fail-open a hold expires in minutes and live holds per website remain capped
    onBackendFailure: 'allow',
    onUnresolvedClient: 'deny',
  },
  confirmClient: {
    id: 'booking.confirm-client',
    limit: 12,
    windowSeconds: SECONDS_PER_MINUTE,
    onBackendFailure: 'deny',
    onUnresolvedClient: 'skip',
  },
  lookupClient: {
    id: 'booking.lookup-client',
    limit: 10,
    windowSeconds: SECONDS_PER_MINUTE,
    onBackendFailure: 'deny',
    onUnresolvedClient: 'skip',
  },
  changeClient: {
    id: 'booking.change-client',
    limit: 10,
    windowSeconds: SECONDS_PER_MINUTE,
    onBackendFailure: 'deny',
    onUnresolvedClient: 'skip',
  },
  claimActor: {
    id: 'booking.claim-actor',
    limit: 30,
    windowSeconds: SECONDS_PER_MINUTE,
    onBackendFailure: 'deny',
  },
  employeeActor: {
    id: 'booking.employee-actor',
    limit: 60,
    windowSeconds: SECONDS_PER_MINUTE,
    onBackendFailure: 'deny',
  },
  staffActor: {
    id: 'booking.staff-actor',
    limit: 60,
    windowSeconds: SECONDS_PER_MINUTE,
    onBackendFailure: 'deny',
  },
} as const satisfies Record<string, RateLimitPolicy>;
