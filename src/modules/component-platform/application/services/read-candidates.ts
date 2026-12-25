import { err, ok, ResultAsync } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';

import { SELECTION_SCAN } from '../../domain/content/list-scale';

import { recordIdOf } from './merge-batches';

import type { ContentKind, ContentOf } from '../../domain/content/content-definitions';
import type {
  ContentBatch,
  ContentRequest,
  ContentSource,
  ContentSourceError,
} from '../../domain/ports/content-source.port';

/** Appends records that have not been seen yet (a record that moved between reads stays once). */
function collectUnique<K extends ContentKind>(
  target: Array<ContentOf<K>>,
  seenIds: Set<string>,
  incoming: ReadonlyArray<ContentOf<K>>,
): void {
  for (const item of incoming) {
    const id = recordIdOf(item);
    if (id === undefined) {
      target.push(item);
      continue;
    }
    if (!seenIds.has(id)) {
      seenIds.add(id);
      target.push(item);
    }
  }
}

async function scanCandidates<K extends ContentKind>(
  live: ContentSource,
  request: Omit<ContentRequest<K>, 'window'>,
  firstWindow: number,
): Promise<AppResult<ContentBatch<K>, ContentSourceError>> {
  const firstResult = await live.list({
    ...request,
    window: { limit: firstWindow, offset: 0 },
    shouldFitSourceBudget: true,
  });
  if (firstResult.isErr()) {
    return err(firstResult.error);
  }

  const first = firstResult.value;
  const items: Array<ContentOf<K>> = [];
  const seenIds = new Set<string>();
  collectUnique(items, seenIds, first.items);

  let rejected = first.rejected;
  let isTruncated = first.isTruncated;
  let offset = Math.min(firstWindow, first.maxWindowRecords ?? firstWindow);
  let pagesRead = 1;
  const pageBudget = first.maxWindowRecords ?? SELECTION_SCAN.window;

  while (
    isTruncated &&
    pageBudget > 0 &&
    offset < SELECTION_SCAN.records &&
    pagesRead < SELECTION_SCAN.maxPages
  ) {
    const limit = Math.min(SELECTION_SCAN.window, SELECTION_SCAN.records - offset, pageBudget);
    if (limit <= 0) {
      break;
    }

    const nextResult = await live.list({ ...request, window: { limit, offset } });
    if (nextResult.isErr()) {
      // The dataset answered before, so `not_found` marks a window past the source's own budget.
      if (nextResult.error.kind === 'not_found') {
        break;
      }
      return err(nextResult.error);
    }

    collectUnique(items, seenIds, nextResult.value.items);
    rejected += nextResult.value.rejected;
    isTruncated = nextResult.value.isTruncated;
    offset += limit;
    pagesRead += 1;
  }

  return ok({
    maxWindowRecords: first.maxWindowRecords,
    provenance: first.provenance,
    items,
    rejected,
    isTruncated,
  });
}

/**
 * The records a selection may choose from: the first window, then the ones
 * after it until the dataset ends, `SELECTION_SCAN.records` are read, or
 * `SELECTION_SCAN.maxPages` sequential reads are reached. A dataset that fits
 * the first window costs one read. A source that refuses to read further ends
 * the scan, and the batch stays marked as truncated. A failing source fails
 * the read: a calendar that silently lacks its later part is worse than none.
 */
export function readCandidates<K extends ContentKind>(
  live: ContentSource,
  request: Omit<ContentRequest<K>, 'window'>,
  firstWindow: number,
): AppResultAsync<ContentBatch<K>, ContentSourceError> {
  return new ResultAsync(scanCandidates(live, request, firstWindow));
}
