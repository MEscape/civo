import { combine, combineAsync, errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isDefined, startOfDay, trimToNull, unique } from '@lib/utils';

import { needsWiderRead } from '../../domain/content/select-content';
import { contentDatasetNotFound } from '../../domain/errors/component-platform-errors';
import { parseDatasetId, parseWebsiteId } from '../../domain/models/ids';
import { resolveListLimit, resolveListOffset } from '../component-platform-limits';
import { liveView, sampleView } from '../services/content-list-views';
import { readCandidates } from '../services/read-candidates';

import type { ContentKind } from '../../domain/content/content-definitions';
import type { ContentSelectionOptions } from '../../domain/content/select-content';
import type { DatasetId, WebsiteId } from '../../domain/models/ids';
import type { PublicComponentPlatformDependencies } from '../component-platform-dependencies';
import type {
  ContentListRequest,
  ContentListView,
  ContentLoadError,
} from '../contracts/content-views';

/** The primary dataset first, then the further ones; blanks and repeats dropped. */
function distinctDatasetIds(request: ContentListRequest<ContentKind>): readonly string[] {
  return unique(
    [request.datasetId, ...(request.additionalDatasetIds ?? [])]
      .map((id) => trimToNull(id) ?? undefined)
      .filter(isDefined),
  );
}

/**
 * Lists the records a content component shows. Always bounded.
 *
 * What a failing or missing source means depends on who is looking:
 *  - published: nothing bound is an empty list, a failing source is an
 *    error. Sample data would put invented events in front of citizens.
 *  - draft: both fall back to labelled sample data, so an editor can lay a
 *    page out before the municipality's API is mapped. The fallback names
 *    its cause instead of hiding it.
 *
 * A kind that filters or orders its records is read beyond the Limit
 * (`readCandidates`): the first records of a calendar are often the past ones.
 *
 * @authorization public Renders content for pages anyone may read; datasets are read through data-sources within the rendering website.
 * @rate-limit none Runs while published pages render, which are served from release snapshots and caches; a per-visitor budget would make every page dynamic. The one public action that exposes it to a visitor’s browser, `ReadTrendWindow`, is limited.
 */
export class ListContent {
  constructor(private readonly deps: PublicComponentPlatformDependencies) {}

  execute<K extends ContentKind>(
    request: ContentListRequest<K>,
  ): AppResultAsync<ContentListView<K>, ContentLoadError> {
    const { clock, timeZone } = this.deps;
    const { kind } = request;
    const isDraft = request.mode === 'draft';
    const website = parseWebsiteId(request.websiteId);
    if (website.isErr()) {
      return errAsync(website.error);
    }

    // Canonical instants compare chronologically as text, which is how content is selected.
    const now = clock.now();
    const selection: ContentSelectionOptions = {
      at: { now: now.toISOString(), today: startOfDay(now, timeZone).toISOString() },
      category: trimToNull(request.category),
      limit: resolveListLimit(kind, request.limit),
    };

    const rawDatasetIds = distinctDatasetIds(request);
    if (rawDatasetIds.length === 0) {
      return okAsync(
        isDraft
          ? sampleView(kind, selection, null)
          : { items: [], isTruncated: false, maxWindowRecords: null, origin: { kind: 'unbound' } },
      );
    }

    // A malformed id is "not found", like an unknown one: a visitor learns nothing about which ids exist.
    // Every dataset must answer: a calendar that silently lacks one district is worse than none.
    return combine(rawDatasetIds.map((id) => parseDatasetId(id)))
      .mapErr(contentDatasetNotFound)
      .asyncAndThen((datasetIds) =>
        combineAsync(
          datasetIds.map((datasetId) =>
            this.read({ kind, datasetId, websiteId: website.value }, selection, request.offset),
          ),
        ),
      )
      .map((batches) => liveView(kind, selection, batches))
      .orElse((error): AppResultAsync<ContentListView<K>, ContentLoadError> =>
        isDraft ? okAsync(sampleView(kind, selection, error.code)) : errAsync(error),
      );
  }

  /**
   * The window a visitor moved to is read as it is, or refused; a list from the start is read as far
   * as its rules need and its source allows.
   */
  private read<K extends ContentKind>(
    dataset: { readonly kind: K; readonly datasetId: DatasetId; readonly websiteId: WebsiteId },
    { category, limit }: ContentSelectionOptions,
    requestedOffset: number | undefined,
  ) {
    const { live } = this.deps;
    const offset = resolveListOffset(requestedOffset);
    return offset === 0 && needsWiderRead(dataset.kind, category)
      ? readCandidates(live, dataset, limit)
      : live.list({
          ...dataset,
          window: { limit, offset },
          shouldFitSourceBudget: requestedOffset === undefined,
        });
  }
}
