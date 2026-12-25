import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isDefined } from '@lib/utils';

import { SELECTION_SCAN } from '../../domain/content/list-scale';

import { recordIdOf } from './merge-batches';

import type { ContentKind } from '../../domain/content/content-definitions';
import type {
  ContentBatch,
  ContentRequest,
  ContentSource,
  ContentSourceError,
} from '../../domain/ports/content-source.port';

/** One batch from two consecutive windows; a record that moved between the reads is kept once. */
function append<K extends ContentKind>(
  read: ContentBatch<K>,
  next: ContentBatch<K>,
): ContentBatch<K> {
  const seen = new Set(read.items.map(recordIdOf).filter(isDefined));
  return {
    ...read,
    items: [
      ...read.items,
      ...next.items.filter((item) => {
        const id = recordIdOf(item);
        return id === undefined || !seen.has(id);
      }),
    ],
    rejected: read.rejected + next.rejected,
    isTruncated: next.isTruncated,
  };
}

/**
 * The records a selection may choose from: the first window, then the ones
 * after it until the dataset ends or `SELECTION_SCAN.records` are read. A
 * dataset that fits the first window costs one read. A source that refuses to
 * read further ends the scan, and the batch stays marked as truncated. A
 * failing source fails the read: a calendar that silently lacks its later
 * part is worse than none.
 */
export function readCandidates<K extends ContentKind>(
  live: ContentSource,
  request: Omit<ContentRequest<K>, 'window'>,
  firstWindow: number,
): AppResultAsync<ContentBatch<K>, ContentSourceError> {
  const readOn = (
    read: ContentBatch<K>,
    offset: number,
  ): AppResultAsync<ContentBatch<K>, ContentSourceError> => {
    const limit = Math.min(
      SELECTION_SCAN.window,
      SELECTION_SCAN.records - offset,
      read.maxWindowRecords ?? SELECTION_SCAN.window,
    );
    return !read.isTruncated || limit <= 0
      ? okAsync(read)
      : live
          .list({ ...request, window: { limit, offset } })
          .andThen((next) => readOn(append(read, next), offset + limit))
          // The dataset answered before, so this is a window beyond the source's own budget.
          .orElse((error) => (error.kind === 'not_found' ? okAsync(read) : errAsync(error)));
  };

  return live
    .list({
      ...request,
      window: { limit: firstWindow, offset: 0 },
      shouldFitSourceBudget: true,
    })
    .andThen((first) =>
      readOn(first, Math.min(firstWindow, first.maxWindowRecords ?? firstWindow)),
    );
}
