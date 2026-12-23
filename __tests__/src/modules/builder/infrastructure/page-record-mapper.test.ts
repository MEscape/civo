import { describe, expect, it } from 'vitest';

import { BUILDER_ERROR_CODES } from '@modules/builder/domain/errors/builder-errors';
import {
  toNullablePage,
  toPageListItem,
  toReleasePage,
  toSavedRevision,
} from '@modules/builder/infrastructure/prisma/page-record-mapper';

import { dateToInstant } from '@lib/db';

const NOW = new Date('2026-04-01T10:00:00.000Z');
const INSTANT = dateToInstant(NOW);

const BASE_RECORD = {
  id: '11111111-1111-4111-8111-111111111111',
  tenantId: '22222222-2222-4222-8222-222222222222',
  websiteId: '22222222-2222-4222-8222-222222222222',
  path: 'about',
  title: 'About',
  version: 3,
  createdAt: INSTANT,
  updatedAt: INSTANT,
};

const VALID_CONFIG = { type: 'page', children: [] };

describe('page-record-mapper', () => {
  it('restores a valid page record and handles null cleanly', () => {
    expect(toNullablePage(null)._unsafeUnwrap()).toBeNull();

    const restored = toNullablePage({ ...BASE_RECORD, configs: [{ content: VALID_CONFIG }] });
    expect(restored._unsafeUnwrap()).toMatchObject({
      id: BASE_RECORD.id,
      tenantId: BASE_RECORD.tenantId,
      websiteId: BASE_RECORD.websiteId,
      version: 3,
      createdAt: NOW,
      updatedAt: NOW,
      config: VALID_CONFIG,
    });
  });

  it('fails closed with pageConfigCorrupted when a page has missing or invalid config JSON', () => {
    const missing = toNullablePage({ ...BASE_RECORD, configs: [] });
    expect(missing._unsafeUnwrapErr()).toMatchObject({
      kind: 'unexpected',
      code: BUILDER_ERROR_CODES.pageConfigCorrupted,
    });

    const damaged = toNullablePage({ ...BASE_RECORD, configs: [{ content: { bad: true } }] });
    expect(damaged._unsafeUnwrapErr()).toMatchObject({
      kind: 'unexpected',
      code: BUILDER_ERROR_CODES.pageConfigCorrupted,
    });
  });

  it('maps list items leniently, yielding null config when stored JSON is corrupted', () => {
    const valid = toPageListItem({ ...BASE_RECORD, configs: [{ content: VALID_CONFIG }] });
    expect(valid.config).toEqual(VALID_CONFIG);

    const damaged = toPageListItem({ ...BASE_RECORD, configs: [{ content: 'corrupt' }] });
    expect(damaged.config).toBeNull();
  });

  it('distinguishes ready, config_missing, and config_invalid for release pages', () => {
    expect(toReleasePage({ ...BASE_RECORD, configs: [{ content: VALID_CONFIG }] }).state).toEqual({
      status: 'ready',
      config: VALID_CONFIG,
    });
    expect(toReleasePage({ ...BASE_RECORD, configs: [] }).state).toEqual({
      status: 'config_missing',
    });
    expect(toReleasePage({ ...BASE_RECORD, configs: [{ content: 42 }] }).state).toEqual({
      status: 'config_invalid',
    });
  });

  it('maps saved revision timestamps back to UTC Date', () => {
    expect(toSavedRevision({ version: 4, updatedAt: INSTANT })).toEqual({
      version: 4,
      savedAt: NOW,
    });
  });
});
