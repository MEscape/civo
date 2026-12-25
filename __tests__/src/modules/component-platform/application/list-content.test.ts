import { describe, expect, it } from 'vitest';

import type { PublicComponentPlatformDependencies } from '@modules/component-platform/application/component-platform-dependencies';
import { ListContent } from '@modules/component-platform/application/queries/list-content';
import { ListContentCategories } from '@modules/component-platform/application/queries/list-content-categories';
import { ReadTrendWindow } from '@modules/component-platform/application/queries/read-trend-window';
import { COMPONENT_REGISTRY } from '@modules/component-platform/domain/components/platform-registry';
import type { ContentKind } from '@modules/component-platform/domain/content/content-definitions';
import { LIST_LIMITS, SELECTION_SCAN } from '@modules/component-platform/domain/content/list-scale';
import {
  contentDatasetNotFound,
  contentSourceFailed,
} from '@modules/component-platform/domain/errors/component-platform-errors';
import type {
  ContentBatch,
  ContentRequest,
  ContentSource,
  ContentSourceError,
} from '@modules/component-platform/domain/ports/content-source.port';

import type { Clock } from '@lib/clock';
import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { addDays } from '@lib/utils';

const NOW = '2030-06-01T08:00:00.000Z';
const WEBSITE_ID = '3b0f6f2e-8a51-4c9d-9e27-5d1a7c4b2f80';
const FIRST = 'dataset-north';
const SECOND = 'dataset-south';

const clock: Clock = { now: () => new Date(NOW) };

interface WasteRecord {
  readonly id: string;
  readonly date: string;
  readonly wasteType: 'restmuell' | 'papier' | 'gelberSack';
  readonly district: string;
}

const RECORDS: Readonly<Record<string, readonly WasteRecord[]>> = {
  [FIRST]: [
    { id: '1', date: '2030-06-05T06:00:00.000Z', wasteType: 'restmuell', district: 'Nord' },
    { id: '2', date: '2030-06-09T06:00:00.000Z', wasteType: 'papier', district: 'Nord' },
  ],
  [SECOND]: [
    { id: '1', date: '2030-06-03T06:00:00.000Z', wasteType: 'gelberSack', district: 'Süd' },
  ],
};

/** A content source that serves windows of fixed records per dataset and fails for the ids in `failing`. */
class FakeContentSource implements ContentSource {
  readonly requested: string[] = [];
  readonly windows: Array<ContentRequest<ContentKind>['window']> = [];
  /** Windows that start at or after this record end in `lateError`. */
  failsFrom = Number.POSITIVE_INFINITY;
  lateError: ContentSourceError = contentSourceFailed(new Error('offline'));
  maxWindowRecords: number | null = null;

  constructor(
    private readonly failing: ReadonlySet<string> = new Set(),
    private readonly records: Readonly<Record<string, readonly unknown[]>> = RECORDS,
  ) {}

  list<K extends ContentKind>(
    request: ContentRequest<K>,
  ): AppResultAsync<ContentBatch<K>, ContentSourceError> {
    const { limit, offset } = request.window;
    this.requested.push(request.datasetId);
    this.windows.push(request.window);
    if (this.failing.has(request.datasetId)) {
      return errAsync(contentDatasetNotFound());
    }
    if (offset >= this.failsFrom) {
      return errAsync(this.lateError);
    }
    const budget = this.maxWindowRecords ?? Number.POSITIVE_INFINITY;
    if (limit > budget && request.shouldFitSourceBudget !== true) {
      return errAsync(contentDatasetNotFound());
    }
    const all = this.records[request.datasetId] ?? [];
    const end = offset + Math.min(limit, budget);
    return okAsync({
      // The fake holds records of the one kind its test asks for.
      items: all.slice(offset, end) as unknown as ContentBatch<K>['items'],
      isTruncated: end < all.length,
      rejected: 0,
      maxWindowRecords: this.maxWindowRecords,
      provenance: null,
    });
  }
}

function dependencies(source: ContentSource): PublicComponentPlatformDependencies {
  return { registry: COMPONENT_REGISTRY, live: source, clock, timeZone: 'Europe/Berlin' };
}

describe('ListContent with several datasets', () => {
  it('carries the smallest contributing source budget into the rendered view', async () => {
    const source = new FakeContentSource();
    const bounded: ContentSource = {
      list: (request) =>
        source
          .list(request)
          .map((batch) => ({ ...batch, maxWindowRecords: request.datasetId === FIRST ? 50 : 10 })),
    };
    const result = await new ListContent(dependencies(bounded)).execute({
      kind: 'WasteCollectionEntry',
      mode: 'published',
      websiteId: WEBSITE_ID,
      datasetId: FIRST,
      additionalDatasetIds: [SECOND],
      limit: 1,
    });
    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.maxWindowRecords).toBe(10);
    }
  });
  const request = {
    kind: 'WasteCollectionEntry',
    mode: 'published',
    websiteId: WEBSITE_ID,
  } as const;

  it('keeps a single dataset exactly as before, ids untouched', async () => {
    const source = new FakeContentSource();
    const result = await new ListContent(dependencies(source)).execute({
      ...request,
      datasetId: FIRST,
    });

    const view = result._unsafeUnwrap();
    expect(view.items.map((item) => item.id)).toEqual(['1', '2']);
    expect(view.origin).toEqual({ kind: 'live', sources: [], rejected: 0 });
  });

  it('merges the primary and further datasets into one list ordered by date', async () => {
    const source = new FakeContentSource();
    const result = await new ListContent(dependencies(source)).execute({
      ...request,
      datasetId: FIRST,
      additionalDatasetIds: [SECOND],
    });

    const view = result._unsafeUnwrap();
    expect(view.items.map((item) => item.district)).toEqual(['Süd', 'Nord', 'Nord']);
    expect(source.requested).toEqual([FIRST, SECOND]);
  });

  it('keeps record ids unique when two datasets reuse the same id', async () => {
    const result = await new ListContent(dependencies(new FakeContentSource())).execute({
      ...request,
      datasetId: FIRST,
      additionalDatasetIds: [SECOND],
    });

    const ids = result._unsafeUnwrap().items.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('reads a dataset named twice once, and ignores blank entries', async () => {
    const source = new FakeContentSource();
    await new ListContent(dependencies(source)).execute({
      ...request,
      datasetId: FIRST,
      additionalDatasetIds: [FIRST, '  ', SECOND],
    });

    expect(source.requested).toEqual([FIRST, SECOND]);
  });

  it('applies the category filter and the limit across all datasets', async () => {
    const result = await new ListContent(dependencies(new FakeContentSource())).execute({
      ...request,
      datasetId: FIRST,
      additionalDatasetIds: [SECOND],
      category: 'Nord',
      limit: 1,
    });

    const view = result._unsafeUnwrap();
    expect(view.items).toHaveLength(1);
    expect(view.items[0]?.district).toBe('Nord');
    expect(view.isTruncated).toBe(true);
  });

  it('fails a published page when any dataset cannot be read', async () => {
    const source = new FakeContentSource(new Set([SECOND]));
    const result = await new ListContent(dependencies(source)).execute({
      ...request,
      datasetId: FIRST,
      additionalDatasetIds: [SECOND],
    });

    expect(result.isErr()).toBe(true);
  });

  it('falls back to labelled sample data in a draft when any dataset cannot be read', async () => {
    const source = new FakeContentSource(new Set([SECOND]));
    const result = await new ListContent(dependencies(source)).execute({
      ...request,
      mode: 'draft',
      datasetId: FIRST,
      additionalDatasetIds: [SECOND],
    });

    expect(result._unsafeUnwrap().origin.kind).toBe('sample');
  });

  it('treats further datasets without a primary one as bound', async () => {
    const source = new FakeContentSource();
    const result = await new ListContent(dependencies(source)).execute({
      ...request,
      additionalDatasetIds: [SECOND],
    });

    expect(result._unsafeUnwrap().origin).toEqual({ kind: 'live', sources: [], rejected: 0 });
    expect(source.requested).toEqual([SECOND]);
  });

  it('shows sample data in a draft and nothing on a published page while unbound', async () => {
    const deps = dependencies(new FakeContentSource());
    const draft = await new ListContent(deps).execute({ ...request, mode: 'draft' });
    const published = await new ListContent(deps).execute(request);

    expect(draft._unsafeUnwrap().origin).toEqual({ kind: 'sample', cause: null });
    expect(published._unsafeUnwrap().items).toEqual([]);
  });
});

describe('ListContentCategories', () => {
  it('offers the distinct, sorted categories of each requested dataset', async () => {
    const result = await new ListContentCategories(dependencies(new FakeContentSource())).execute({
      websiteId: WEBSITE_ID,
      kinds: ['WasteCollectionEntry'],
      datasets: [
        { id: FIRST, kind: 'WasteCollectionEntry' },
        { id: SECOND, kind: 'WasteCollectionEntry' },
      ],
    });

    expect(result._unsafeUnwrap().byDataset).toEqual({ [FIRST]: ['Nord'], [SECOND]: ['Süd'] });
  });

  it('offers the sample data categories for components that are not bound yet', async () => {
    const result = await new ListContentCategories(dependencies(new FakeContentSource())).execute({
      websiteId: WEBSITE_ID,
      kinds: ['ServiceDetail', 'WasteCollectionEntry', 'NotAKind'],
      datasets: [],
    });

    const { sampleByKind } = result._unsafeUnwrap();
    expect(sampleByKind['ServiceDetail']).toEqual(['Bauen', 'Bürgerservice', 'Steuern']);
    expect(sampleByKind['WasteCollectionEntry']).toEqual(['Bezirk A']);
    expect(sampleByKind).not.toHaveProperty('NotAKind');
  });

  it('offers no categories for a dataset that cannot be read instead of failing the editor', async () => {
    const result = await new ListContentCategories(
      dependencies(new FakeContentSource(new Set([FIRST]))),
    ).execute({
      websiteId: WEBSITE_ID,
      kinds: [],
      datasets: [
        { id: FIRST, kind: 'WasteCollectionEntry' },
        { id: SECOND, kind: 'WasteCollectionEntry' },
      ],
    });

    expect(result._unsafeUnwrap().byDataset).toEqual({ [FIRST]: [], [SECOND]: ['Süd'] });
  });
});

describe('ListContent window', () => {
  const request = {
    kind: 'WasteCollectionEntry',
    mode: 'published',
    websiteId: WEBSITE_ID,
    datasetId: FIRST,
  } as const;

  it('reads exactly the Limit the editor set, from the start of the dataset', async () => {
    const source = new FakeContentSource();

    await new ListContent(dependencies(source)).execute({ ...request, limit: 7 });

    expect(source.windows).toEqual([{ limit: 7, offset: 0 }]);
  });

  it('moves the window where the visitor moved it, and bounds it by the kind', async () => {
    const source = new FakeContentSource();

    await new ListContent(dependencies(source)).execute({ ...request, limit: 5_000, offset: 40 });

    expect(source.windows).toEqual([{ limit: LIST_LIMITS.cards.max, offset: 40 }]);
  });

  it('shows as much as a source with a small budget allows, but refuses a window past it', async () => {
    const source = new FakeContentSource(new Set(), {
      [FIRST]: Array.from({ length: 5 }, (_, index) => ({ id: `m-${String(index)}` })),
    });
    source.maxWindowRecords = 3;
    const list = new ListContent(dependencies(source));
    const chart = { ...request, kind: 'SmartCityObservation' } as const;

    const view = (await list.execute(chart))._unsafeUnwrap();
    expect(view.items).toHaveLength(3);
    expect(view).toMatchObject({ isTruncated: true, maxWindowRecords: 3 });
    expect((await list.execute({ ...chart, limit: 4, offset: 0 })).isErr()).toBe(true);
  });

  it('says the list was cut when the dataset holds more than the window', async () => {
    const view = (
      await new ListContent(dependencies(new FakeContentSource())).execute({ ...request, limit: 1 })
    )._unsafeUnwrap();

    expect(view.isTruncated).toBe(true);
  });
});

/** One collection a day from `firstDay` on, alternating between two districts. */
function collections(count: number, firstDay: string): readonly WasteRecord[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `c-${String(index)}`,
    date: addDays(firstDay, index).toISOString(),
    wasteType: 'papier',
    district: index % 2 === 0 ? 'Nord' : 'Süd',
  }));
}

describe('ListContent beyond the first window', () => {
  const request = {
    kind: 'WasteCollectionEntry',
    mode: 'published',
    websiteId: WEBSITE_ID,
    datasetId: FIRST,
    limit: 2,
  } as const;
  const sourceWith = (records: readonly unknown[]) =>
    new FakeContentSource(new Set(), { [FIRST]: records });

  it('finds the coming collections behind a Limit full of past ones', async () => {
    const source = sourceWith(collections(60, '2030-05-01T00:00:00.000Z'));

    const view = (await new ListContent(dependencies(source)).execute(request))._unsafeUnwrap();

    expect(view.items.map((item) => item.date)).toEqual([
      '2030-06-01T00:00:00.000Z',
      '2030-06-02T00:00:00.000Z',
    ]);
    expect(view.isTruncated).toBe(true);
    expect(source.windows).toEqual([
      { limit: 2, offset: 0 },
      { limit: SELECTION_SCAN.window, offset: 2 },
    ]);
  });

  it('finds a category that starts after the Limit', async () => {
    const records = [
      ...collections(4, '2030-06-02T00:00:00.000Z').map((entry) => ({
        ...entry,
        district: 'Nord',
      })),
      { id: 'late', date: '2030-06-20T00:00:00.000Z', wasteType: 'papier', district: 'West' },
    ];

    const view = (
      await new ListContent(dependencies(sourceWith(records))).execute({
        ...request,
        category: ' West ',
      })
    )._unsafeUnwrap();

    expect(view.items.map((item) => item.id)).toEqual(['late']);
  });

  it('shows the newest articles although the source lists them last', async () => {
    const articles = Array.from({ length: 5 }, (_, index) => ({
      id: `n-${String(index)}`,
      title: `Article ${String(index)}`,
      publishedAt: addDays('2030-01-01T09:00:00.000Z', index).toISOString(),
    }));

    const view = (
      await new ListContent(dependencies(sourceWith(articles))).execute({
        ...request,
        kind: 'NewsItem',
      })
    )._unsafeUnwrap();

    expect(view.items.map((item) => item.id)).toEqual(['n-4', 'n-3']);
  });

  it('stops at its budget and says that the list is not complete', async () => {
    const source = sourceWith(collections(SELECTION_SCAN.records + 50, '2010-01-01T00:00:00.000Z'));

    const view = (await new ListContent(dependencies(source)).execute(request))._unsafeUnwrap();

    const read = source.windows.reduce((sum, window) => sum + window.limit, 0);
    expect(read).toBe(SELECTION_SCAN.records);
    expect(view.isTruncated).toBe(true);
  });

  it('never asks for more than the source allows in one read', async () => {
    const source = sourceWith(collections(60, '2030-05-01T00:00:00.000Z'));
    source.maxWindowRecords = 25;

    await new ListContent(dependencies(source)).execute(request);

    expect(source.windows).toEqual([
      { limit: 2, offset: 0 },
      { limit: 25, offset: 2 },
      { limit: 25, offset: 27 },
      { limit: 25, offset: 52 },
    ]);
  });

  it('continues where a first read cut short by the source budget ended', async () => {
    const source = sourceWith(collections(60, '2030-05-01T00:00:00.000Z'));
    source.maxWindowRecords = 25;

    const view = (
      await new ListContent(dependencies(source)).execute({ ...request, limit: 40 })
    )._unsafeUnwrap();

    expect(source.windows).toEqual([
      { limit: 40, offset: 0 },
      { limit: 25, offset: 25 },
      { limit: 25, offset: 50 },
    ]);
    expect(view.items).toHaveLength(29);
    expect(view.isTruncated).toBe(false);
  });

  it('fails instead of showing a calendar that lacks its later part', async () => {
    const source = sourceWith(collections(60, '2030-05-01T00:00:00.000Z'));
    source.failsFrom = 2;

    expect((await new ListContent(dependencies(source)).execute(request)).isErr()).toBe(true);
  });

  it('shows what it has when the source refuses to be read further', async () => {
    const source = sourceWith(collections(60, '2030-06-02T00:00:00.000Z'));
    source.failsFrom = 2;
    source.lateError = contentDatasetNotFound();

    const view = (await new ListContent(dependencies(source)).execute(request))._unsafeUnwrap();

    expect(view.items).toHaveLength(2);
    expect(view.isTruncated).toBe(true);
  });

  it('keeps a record once when it moved between two reads', async () => {
    const [first, second] = collections(2, '2030-06-02T00:00:00.000Z');
    const source = sourceWith([first, second, second]);

    const view = (
      await new ListContent(dependencies(source)).execute({ ...request, limit: 2 })
    )._unsafeUnwrap();

    expect(view.items.map((item) => item.id)).toEqual(['c-0', 'c-1']);
    expect(view.isTruncated).toBe(false);
  });

  it('reads one window of a kind that is shown as a whole dataset', async () => {
    const source = sourceWith(collections(60, '2030-05-01T00:00:00.000Z'));

    await new ListContent(dependencies(source)).execute({ ...request, kind: 'GeoFeature' });

    expect(source.windows).toEqual([{ limit: 2, offset: 0 }]);
  });

  it('offers the editor categories that only appear beyond the first window', async () => {
    const records = collections(150, '2030-01-01T00:00:00.000Z').map((entry, index) => ({
      ...entry,
      district: index < 120 ? 'Nord' : 'West',
    }));

    const result = await new ListContentCategories(dependencies(sourceWith(records))).execute({
      websiteId: WEBSITE_ID,
      kinds: [],
      datasets: [{ id: FIRST, kind: 'WasteCollectionEntry' }],
    });

    expect(result._unsafeUnwrap().byDataset).toEqual({ [FIRST]: ['Nord', 'West'] });
  });
});

describe('ListContentCategories of a whole-dataset kind', () => {
  it('reads only the window such a component can show', async () => {
    const source = new FakeContentSource(new Set(), {
      [FIRST]: Array.from({ length: 1_500 }, (_, index) => ({ id: String(index) })),
    });

    await new ListContentCategories(dependencies(source)).execute({
      websiteId: WEBSITE_ID,
      kinds: [],
      datasets: [{ id: FIRST, kind: 'ServiceDetail' }],
    });

    expect(source.windows).toEqual([{ limit: LIST_LIMITS.dataset.max, offset: 0 }]);
  });

  it('fits a tight source budget and deduplicates repeated dataset entries', async () => {
    const source = new FakeContentSource(new Set(), {
      [FIRST]: [
        { id: 's-1', title: 'Passport', href: '/a', category: 'Citizens' },
        { id: 's-2', title: 'Permit', href: '/b', category: 'Building' },
      ],
    });
    source.maxWindowRecords = 2;

    const result = await new ListContentCategories(dependencies(source)).execute({
      websiteId: WEBSITE_ID,
      kinds: ['ServiceDetail', 'ServiceDetail'],
      datasets: [
        { id: ` ${FIRST} `, kind: 'ServiceDetail' },
        { id: FIRST, kind: 'ServiceDetail' },
      ],
    });

    expect(result._unsafeUnwrap().byDataset).toEqual({ [FIRST]: ['Building', 'Citizens'] });
    expect(source.requested).toEqual([FIRST]);
  });
});

describe('readCandidates page budget safeguards', () => {
  it('caps total pages fetched when a source advertises a tiny window budget', async () => {
    const source = new FakeContentSource(new Set(), {
      [FIRST]: collections(100, '2010-01-01T00:00:00.000Z'),
    });
    source.maxWindowRecords = 1;

    const view = (
      await new ListContent(dependencies(source)).execute({
        kind: 'WasteCollectionEntry',
        mode: 'published',
        websiteId: WEBSITE_ID,
        datasetId: FIRST,
        limit: 1,
      })
    )._unsafeUnwrap();

    expect(source.windows).toHaveLength(SELECTION_SCAN.maxPages);
    expect(view.isTruncated).toBe(true);
  });
});

describe('ReadTrendWindow series normalization', () => {
  it('treats whitespace-only series as unselected instead of filtering everything out', async () => {
    const source = new FakeContentSource(new Set(), {
      [FIRST]: [{ id: 'o-1', series: 'Water', observedAt: '2030-06-01T08:00:00.000Z', value: 12 }],
    });
    const result = await new ReadTrendWindow({
      listContent: new ListContent(dependencies(source)),
      rateLimiter: {
        enforce: () =>
          okAsync({ limit: 60, remaining: 59, resetAfterSeconds: 60, degraded: false }),
        enforceAll: () => okAsync([]),
      },
      clientAddress: { current: () => Promise.resolve({ kind: 'unresolved-client' }) },
    }).execute({
      websiteId: WEBSITE_ID,
      datasetId: FIRST,
      series: '   ',
      limit: 10,
      offset: 0,
    });

    expect(result._unsafeUnwrap().points).toHaveLength(1);
  });
});

describe('ListContent website', () => {
  it('refuses a website id that is not a UUID before reading anything', async () => {
    const source = new FakeContentSource();

    const result = await new ListContent(dependencies(source)).execute({
      kind: 'Event',
      mode: 'published',
      websiteId: 'website-1',
      datasetId: FIRST,
    });

    expect(result.isErr()).toBe(true);
    expect(source.requested).toEqual([]);
  });
});
