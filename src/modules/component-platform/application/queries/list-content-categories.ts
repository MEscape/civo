import { combineAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { trimToNull, unique } from '@lib/utils';

import { categoriesOf, sampleCategoriesOf } from '../../domain/content/content-categories';
import { getContentDefinition, isContentKind } from '../../domain/content/content-definitions';
import { parseDatasetId, parseWebsiteId } from '../../domain/models/ids';
import { maxListLimit } from '../component-platform-limits';
import { readCandidates } from '../services/read-candidates';

import type { ContentKind } from '../../domain/content/content-definitions';
import type { DatasetId, WebsiteId } from '../../domain/models/ids';
import type { ContentSource } from '../../domain/ports/content-source.port';
import type { PublicComponentPlatformDependencies } from '../component-platform-dependencies';
import type { ContentCategoriesRequest, ContentCategoriesView } from '../contracts/content-views';

type DatasetCategories = readonly [datasetId: string, categories: readonly string[]];

/** One dataset's categories, collected as far as a filter on them would search; a dataset that cannot be read offers none instead of failing the editor. */
function readCategories(
  live: ContentSource,
  read: {
    readonly kind: ContentKind;
    readonly rawId: string;
    readonly datasetId: DatasetId;
    readonly websiteId: WebsiteId;
  },
): AppResultAsync<DatasetCategories, never> {
  const { kind, rawId, datasetId, websiteId } = read;
  const dataset = { kind, datasetId, websiteId };
  const limit = maxListLimit(kind);
  const batch =
    getContentDefinition(kind).scale === 'dataset'
      ? live.list({ ...dataset, window: { limit, offset: 0 }, shouldFitSourceBudget: true })
      : readCandidates(live, dataset, limit);
  return batch
    .map(({ items }): DatasetCategories => [rawId, categoriesOf(kind, items)])
    .orElse(() => okAsync<DatasetCategories>([rawId, []]));
}

/**
 * The category values the editor offers for components that filter by one
 * (a district, a service category): the values each bound dataset really
 * contains, and those of the sample data a draft shows while nothing is bound.
 *
 * An unreadable dataset simply offers no values: the editor still works, the
 * dataset's own failure is reported where it is read for rendering.
 *
 * @authorization public Called only by the editor route after it authorized the page; datasets are read through data-sources within the given website and only distinct category labels leave.
 * @rate-limit none Runs for the editor, after the route authorized the page; the dataset reads it triggers are bounded by data-sources.
 */
export class ListContentCategories {
  constructor(private readonly deps: PublicComponentPlatformDependencies) {}

  execute(request: ContentCategoriesRequest): AppResultAsync<ContentCategoriesView, never> {
    const { live } = this.deps;
    const sampleByKind = Object.fromEntries(
      unique(request.kinds.filter(isContentKind)).map((kind) => [kind, sampleCategoriesOf(kind)]),
    );
    const parsedWebsite = parseWebsiteId(request.websiteId);
    if (parsedWebsite.isErr()) {
      return okAsync({ byDataset: {}, sampleByKind });
    }

    const seenDatasets = new Set<string>();
    const reads = request.datasets.flatMap((dataset) => {
      const trimmedId = trimToNull(dataset.id);
      if (trimmedId === null || seenDatasets.has(trimmedId) || !isContentKind(dataset.kind)) {
        return [];
      }
      const parsedDataset = parseDatasetId(trimmedId);
      if (parsedDataset.isErr()) {
        return [];
      }
      seenDatasets.add(trimmedId);
      return [
        readCategories(live, {
          kind: dataset.kind,
          rawId: trimmedId,
          datasetId: parsedDataset.value,
          websiteId: parsedWebsite.value,
        }),
      ];
    });

    return combineAsync(reads).map((entries) => ({
      byDataset: Object.fromEntries(entries),
      sampleByKind,
    }));
  }
}
