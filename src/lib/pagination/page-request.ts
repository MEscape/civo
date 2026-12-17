/** Which slice of a list is wanted. Pages count from 1. */
export interface PageRequest {
  readonly page: number;
  readonly pageSize: number;
}

/** The bounds one list applies to a request. */
export interface PageLimits {
  readonly defaultPageSize: number;
  /** The most one request may ask for: a list is never unbounded, whatever the URL says. */
  readonly maxPageSize: number;
}

/** What a list uses unless it declares its own limits. */
export const DEFAULT_PAGE_LIMITS: PageLimits = { defaultPageSize: 25, maxPageSize: 100 };

/** The page sizes a user can choose in the interface (all within `DEFAULT_PAGE_LIMITS`). */
// eslint-disable-next-line no-magic-numbers -- the choices themselves are the definition
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

/** Largest safe SQL `OFFSET` (Postgres 32-bit signed integer ceiling), preventing overflow on hand-edited URLs. */
const MAX_PAGE_OFFSET = 2_147_483_647;
const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;

/** One slice of a list, with what a page control needs to draw itself. */
export interface Page<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  /** Every item that matches the filters, not only this page. */
  readonly total: number;
  readonly pageCount: number;
}

function toPositiveInteger(raw: unknown): number | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!POSITIVE_INTEGER_PATTERN.test(trimmed)) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 1 ? raw : null;
}

/**
 * The slice a request asks for, from untrusted values (the page and size
 * query parameters): anything that is not a base-10 whole number of at least 1 falls
 * back to the default, `pageSize` never exceeds the limit, and `page` is bounded so
 * `offsetOf(request)` never overflows SQL `OFFSET`. Never throws, so a hand-edited URL
 * shows a valid page instead of an error.
 */
export function resolvePageRequest(
  raw: { readonly page?: unknown; readonly pageSize?: unknown },
  limits: PageLimits = DEFAULT_PAGE_LIMITS,
): PageRequest {
  const size = toPositiveInteger(raw.pageSize) ?? limits.defaultPageSize;
  const pageSize = Math.min(size, limits.maxPageSize);
  const maxPage = Math.floor(MAX_PAGE_OFFSET / Math.max(1, pageSize)) + 1;
  return {
    page: Math.min(toPositiveInteger(raw.page) ?? 1, maxPage),
    pageSize,
  };
}

/** How many rows a repository skips for this page. */
export function offsetOf(request: PageRequest): number {
  return (request.page - 1) * request.pageSize;
}

/** Pages needed for `total` items; an empty list still has one (empty) page. */
export function pageCountOf(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
}

/** The page of `items` that a repository read for `request`. */
export function toPage<T>(items: readonly T[], total: number, request: PageRequest): Page<T> {
  return {
    items,
    page: request.page,
    pageSize: request.pageSize,
    total,
    pageCount: pageCountOf(total, request.pageSize),
  };
}

/** A request moved back onto the last page when it points past the end (items were deleted meanwhile). */
export function clampToLastPage(request: PageRequest, total: number): PageRequest {
  return { ...request, page: Math.min(request.page, pageCountOf(total, request.pageSize)) };
}
