import { toNextJsHandler } from 'better-auth/next-js';

import type { InfrastructureAppError, RateLimitedAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';
import { once } from '@lib/utils';

import type { BetterAuthInstance } from './create-auth';

type RouteHandler = (request: Request) => Promise<Response>;

export interface AuthRouteHandlers {
  readonly GET: RouteHandler;
  readonly POST: RouteHandler;
}

const NOT_FOUND_STATUS = 404;
const RATE_LIMITED_STATUS = 429;
const UNAVAILABLE_STATUS = 503;

/**
 * The only requests that have an HTTP consumer here: emailed verification and reset links.
 * Every other Better Auth endpoint runs in-process through rate-limited, audited use cases.
 */
const LINK_PATHS: readonly RegExp[] = [
  /^\/api\/auth\/verify-email$/,
  /^\/api\/auth\/reset-password\/[^/]+$/,
];

function isAllowedLinkPath(url: string): boolean {
  try {
    const { pathname } = new URL(url);
    return LINK_PATHS.some((path) => path.test(pathname));
  } catch {
    return false;
  }
}

function emptyStatus(code: number, headers?: Record<string, string>): Response {
  return new Response(null, { status: code, ...(headers === undefined ? {} : { headers }) });
}

/**
 * Handlers for `app/api/auth/[...all]/route.ts`. Only `GET` link paths are served, gated by the
 * platform rate limiter (`admit`). `POST` always answers 404.
 */
export function createAuthRouteHandlers(options: {
  readonly isEnabled: boolean;
  readonly getAuth: () => BetterAuthInstance;
  readonly admit: () => AppResultAsync<void, RateLimitedAppError | InfrastructureAppError>;
}): AuthRouteHandlers {
  const getHandlers = once(() => toNextJsHandler(options.getAuth()));

  const handleGet: RouteHandler = async (request) => {
    if (!options.isEnabled || !isAllowedLinkPath(request.url)) {
      return emptyStatus(NOT_FOUND_STATUS);
    }
    const admitted = await options.admit();
    if (admitted.isErr()) {
      const { error } = admitted;
      return error.kind === 'rate_limited'
        ? emptyStatus(RATE_LIMITED_STATUS, { 'Retry-After': String(error.retryAfterSeconds) })
        : emptyStatus(UNAVAILABLE_STATUS);
    }
    return getHandlers().GET(request);
  };

  return {
    GET: handleGet,
    POST: () => Promise.resolve(emptyStatus(NOT_FOUND_STATUS)),
  };
}
