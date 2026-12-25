import { isPlainObject } from '@lib/utils';

import type { ContentKind, ContentOf } from '../../domain/content/content-definitions';
import type { ContentBatch } from '../../domain/ports/content-source.port';
import type { ContentOrigin } from '../contracts/content-views';

function hasId(item: unknown): item is { readonly id: string } {
  return isPlainObject(item) && typeof item['id'] === 'string';
}

/** The record's own id; `undefined` for a kind that has none (opening hours). */
export function recordIdOf(item: unknown): string | undefined {
  return hasId(item) ? item.id : undefined;
}

/**
 * One list from one batch per dataset. Record ids are only unique inside
 * their own dataset, so with several datasets each id is namespaced by its
 * dataset's position; a single dataset keeps its ids untouched.
 */
export function mergeItems<K extends ContentKind>(
  batches: ReadonlyArray<ContentBatch<K>>,
): ReadonlyArray<ContentOf<K>> {
  const [only] = batches;
  if (batches.length === 1 && only !== undefined) {
    return only.items;
  }
  return batches.flatMap((batch, index) =>
    batch.items.map((item) =>
      hasId(item) ? { ...item, id: `${String(index)}:${item.id}` } : item,
    ),
  );
}

/** Evidence and rejected records of every contributing dataset. */
export function mergeOrigins(
  batches: ReadonlyArray<ContentBatch<ContentKind>>,
): Extract<ContentOrigin, { kind: 'live' }> {
  return {
    kind: 'live',
    sources: batches.flatMap((batch) => (batch.provenance === null ? [] : [batch.provenance])),
    rejected: batches.reduce((count, batch) => count + batch.rejected, 0),
  };
}

/** A combined view must respect every contributing source's declared read budget. */
export function smallestWindowBudget(
  batches: ReadonlyArray<ContentBatch<ContentKind>>,
): number | null {
  const budgets = batches.flatMap((batch) =>
    batch.maxWindowRecords === null ? [] : [batch.maxWindowRecords],
  );
  return budgets.length === 0 ? null : Math.min(...budgets);
}
