import 'server-only';

import { notFound } from 'next/navigation';

import type { Result } from '@lib/result';

import { escalate } from './escalate';
import { isRefusalKind } from './refusal-kinds';

import type { AppError } from './app-error';

function unwrapOrNotFound<T, E extends AppError>(result: Result<T, E>): T {
  if (result.isOk()) {
    return result.value;
  }
  if (isRefusalKind(result.error.kind)) {
    notFound();
  }
  escalate(result.error);
}

/**
 * Unpacks the value of a successful result, or triggers Next.js `notFound()` for
 * authorization, validation, conflict, or not-found errors so that cross-tenant
 * existence is never disclosed.
 *
 * Unexpected, infrastructure, or rate-limited errors are escalated to the nearest
 * route `error.tsx` boundary.
 *
 * Supports both synchronous `Result<T, E>` and asynchronous `PromiseLike<Result<T, E>>`.
 */
export function orNotFound<T, E extends AppError = AppError>(result: Result<T, E>): T;
export function orNotFound<T, E extends AppError = AppError>(
  promise: PromiseLike<Result<T, E>>,
): Promise<T>;
export function orNotFound<T, E extends AppError = AppError>(
  target: Result<T, E> | PromiseLike<Result<T, E>>,
): T | Promise<T> {
  if ('then' in target) {
    return Promise.resolve(target).then(unwrapOrNotFound);
  }
  return unwrapOrNotFound(target);
}
