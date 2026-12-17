import { cn } from '@lib/utils';

/** Pages to show: the first, the last and the neighbours of the current one; `null` is a gap. */
export function visiblePages(page: number, pageCount: number): ReadonlyArray<number | null> {
  const wanted = new Set([1, pageCount, page - 1, page, page + 1]);
  const pages = [...wanted].filter((candidate) => candidate >= 1 && candidate <= pageCount);
  pages.sort((a, b) => a - b);

  const items: Array<number | null> = [];
  pages.forEach((candidate, index) => {
    const before = pages[index - 1];
    if (before !== undefined && candidate - before > 1) {
      items.push(null);
    }
    items.push(candidate);
  });
  return items;
}

/** Deterministic React key for a `visiblePages()` entry without relying on array indices. */
export function pageEntryKey(
  entry: number | null,
  entries: ReadonlyArray<number | null>,
  index: number,
): string {
  if (entry !== null) {
    return String(entry);
  }
  const previous = entries[index - 1];
  const next = entries[index + 1];
  return `gap-${String(previous ?? 'start')}-${String(next ?? 'end')}`;
}

/** Shared item styling for address-backed and client-state pagers. */
export const PAGER_ITEM =
  'inline-flex h-9 min-w-9 items-center justify-center rounded-token border border-border px-3 text-sm';

export const PAGER_FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus';

/** Shared class string for a numbered page item in either pager. */
export function pagerPageClass(isCurrent: boolean): string {
  return cn(
    PAGER_ITEM,
    PAGER_FOCUS,
    isCurrent ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-canvas',
  );
}
