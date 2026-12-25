import { describe, expect, it, vi } from 'vitest';

import { GetMappedDatasetRecords } from '@modules/data-sources/application/queries/get-mapped-dataset-records';
import type { DataSource } from '@modules/data-sources/domain/models/data-source';
import type { Dataset, DatasetWithSource } from '@modules/data-sources/domain/models/dataset';
import { SnapshotConnector } from '@modules/data-sources/infrastructure/connector/snapshot-connector';
import { Sha256ContentHasher } from '@modules/data-sources/infrastructure/hashing/sha256-content-hasher';

import { okAsync } from '@lib/result';

import { DATASET, SOURCE, dataSourceDependencies } from '../../support/data-source-fixtures';

const WEBSITE_ID = '3b0f6f2e-8a51-4c9d-9e27-5d1a7c4b2f80';
const DATASET_ID = 'b9d5f1f0-6a4e-4a53-8f0a-3c0f5b1f7a11';
const BUDGET = 2;

const PROVENANCE = {
  kind: 'synthetic',
  sourceId: 'test-fixture',
  sourceUrl: null,
  fetchedAt: '2026-11-06T12:00:00.000Z',
  validUntil: null,
  license: null,
  licenseUrl: null,
  attribution: null,
};

/** A snapshot of three records that hands out at most `BUDGET` of them in one read. */
const BUDGETED_SOURCE: DataSource = {
  ...SOURCE,
  kind: 'MOCK',
  config: {
    schemaVersion: 1,
    records: ['One', 'Two', 'Three'].map((title) => ({ id: title.toLowerCase(), title })),
    provenance: PROVENANCE,
    windowPolicy: { schemaVersion: 1, maxRecords: BUDGET, maxOffset: 100, orderBy: null },
  },
};

function query(found: DatasetWithSource | null) {
  const { datasets } = dataSourceDependencies();
  datasets.findWithSourceInWebsite.mockReturnValue(okAsync(found));
  const connector = new SnapshotConnector();
  const fetchBody = vi.spyOn(connector, 'fetchBody');
  return {
    query: new GetMappedDatasetRecords({ datasets, connector, hasher: new Sha256ContentHasher() }),
    datasets,
    fetchBody,
  };
}

const dataset: Dataset = { ...DATASET, path: null };
const request = {
  datasetId: DATASET_ID,
  websiteId: WEBSITE_ID,
  window: { limit: BUDGET + 10, offset: 0 },
};

describe('GetMappedDatasetRecords', () => {
  it('refuses a window beyond the source budget by default', async () => {
    const { query: records } = query({ dataset, source: BUDGETED_SOURCE });

    expect((await records.execute(request))._unsafeUnwrapErr().kind).toBe('validation');
  });

  it('reads what the source allows, marked as truncated, when the caller accepts fewer records', async () => {
    const { query: records } = query({ dataset, source: BUDGETED_SOURCE });

    const view = (
      await records.execute({ ...request, shouldFitSourceBudget: true })
    )._unsafeUnwrap();

    expect(view.records.map((record) => record.values)).toEqual([
      expect.objectContaining({ title: 'One' }),
      expect.objectContaining({ title: 'Two' }),
    ]);
    expect(view).toMatchObject({ truncated: true, maxWindowRecords: BUDGET, skipped: 0 });
  });

  it('never widens a window that already fits the budget', async () => {
    const { query: records, fetchBody } = query({ dataset, source: BUDGETED_SOURCE });

    await records.execute({
      ...request,
      window: { limit: 1, offset: 0 },
      shouldFitSourceBudget: true,
    });

    expect(fetchBody.mock.calls[0]?.[1].window).toEqual({ limit: 1, offset: 0 });
  });

  it('answers a malformed id like an unknown dataset, without a lookup', async () => {
    const { query: records, datasets } = query(null);

    const malformed = await records.execute({ ...request, websiteId: '' });
    expect(malformed._unsafeUnwrapErr().kind).toBe('not_found');
    expect(datasets.findWithSourceInWebsite).not.toHaveBeenCalled();
    expect((await records.execute(request))._unsafeUnwrapErr().kind).toBe('not_found');
  });

  it('reports a dataset without a mapping as a conflict and reads nothing', async () => {
    const { query: records, fetchBody } = query({
      dataset: { ...dataset, mapping: null },
      source: BUDGETED_SOURCE,
    });

    expect((await records.execute(request))._unsafeUnwrapErr().kind).toBe('conflict');
    expect(fetchBody).not.toHaveBeenCalled();
  });
});
