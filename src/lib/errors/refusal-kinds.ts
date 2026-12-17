import type { AppErrorKind } from './app-error';

/**
 * Exhaustive classification of error kinds that mean "this resource is absent or not for you".
 * Using `Record<AppErrorKind, boolean>` forces an explicit compile-time decision whenever a new
 * `AppErrorKind` is added.
 */
const IS_REFUSAL_KIND: Readonly<Record<AppErrorKind, boolean>> = {
  forbidden: true,
  unauthorized: true,
  validation: true,
  not_found: true,
  conflict: true,
  rate_limited: false,
  infrastructure: false,
  unexpected: false,
};

export function isRefusalKind(kind: AppErrorKind): boolean {
  return IS_REFUSAL_KIND[kind];
}
