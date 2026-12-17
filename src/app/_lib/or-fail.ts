import { notFound } from 'next/navigation';

import { authRoutes } from '@modules/auth/client';

import { redirect } from '@i18n';

import { getLocale } from '@i18n/server';

import { matchAppError } from '@lib/errors';
import type { AppError } from '@lib/errors';
import { escalate } from '@lib/errors/escalate';
import type { AppResult } from '@lib/result';

/**
 * Unwraps a use-case result or terminates the route consistently.
 * Not found, forbidden, invalid ids, and conflicts all map to 404 on purpose so
 * routes never disclose whether a resource exists in another tenant. A lost
 * session redirects to sign-in in the visitor's locale; infrastructure,
 * rate-limit, and unexpected errors escalate to `error.tsx`.
 */
export async function orFail<T, E extends AppError>(
  pending: AppResult<T, E> | PromiseLike<AppResult<T, E>>,
): Promise<T> {
  const result = await pending;
  if (result.isOk()) {
    return result.value;
  }

  const handleFailure = matchAppError<() => Promise<never> | never>(result.error, {
    validation: () => () => notFound(),
    not_found: () => () => notFound(),
    forbidden: () => () => notFound(),
    conflict: () => () => notFound(),
    rate_limited: (cause) => () => escalate(cause),
    unauthorized: () => async () =>
      redirect({ href: authRoutes.signIn(), locale: await getLocale() }),
    infrastructure: (cause) => () => escalate(cause),
    unexpected: (cause) => () => escalate(cause),
  });
  return handleFailure();
}
