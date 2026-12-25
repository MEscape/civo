import { describe, expect, it } from 'vitest';

import { normalizeInstants } from '@modules/component-platform/infrastructure/data-sources/normalize-instants';

describe('normalizeInstants', () => {
  const keys = ['startDate', 'endDate'] as const;

  it('normalizes valid calendar dates and leap days to midnight UTC', () => {
    expect(
      normalizeInstants(
        { startDate: '2026-06-10', endDate: ' 2024-02-29 ', title: 'Keep me' },
        keys,
      ),
    ).toEqual({
      startDate: '2026-06-10T00:00:00.000Z',
      endDate: '2024-02-29T00:00:00.000Z',
      title: 'Keep me',
    });
  });

  it('rejects impossible calendar dates instead of silently rolling them over', () => {
    const raw = {
      startDate: '2026-02-31',
      endDate: '2025-02-29',
    };
    expect(normalizeInstants(raw, keys)).toEqual(raw);

    const dateTimeRollover = {
      startDate: '2026-04-31T12:00:00Z',
      endDate: '2026-13-01T00:00:00Z',
    };
    expect(normalizeInstants(dateTimeRollover, keys)).toEqual(dateTimeRollover);
  });

  it('interprets timezone-less timestamps deterministically as UTC and converts offsets', () => {
    expect(
      normalizeInstants(
        {
          startDate: '2026-06-10T14:30:00',
          endDate: '2026-06-10 16:30:00+02:00',
        },
        keys,
      ),
    ).toEqual({
      startDate: '2026-06-10T14:30:00.000Z',
      endDate: '2026-06-10T14:30:00.000Z',
    });

    expect(
      normalizeInstants(
        {
          startDate: '2026-06-10T10:00:00.5-0400',
          endDate: '2026-06-10T10:00:00.123456Z',
        },
        keys,
      ),
    ).toEqual({
      startDate: '2026-06-10T14:00:00.500Z',
      endDate: '2026-06-10T10:00:00.123Z',
    });
  });

  it('leaves malformed timestamps, out-of-range offsets, and invalid Date instances untouched', () => {
    const badDate = new Date('invalid');
    const raw = {
      startDate: '2026-06-10T25:00:00Z',
      endDate: '2026-06-10T12:00:00+25:00',
    };
    expect(normalizeInstants(raw, keys)).toEqual(raw);
    expect(normalizeInstants({ startDate: badDate }, keys)).toEqual({ startDate: badDate });
    expect(normalizeInstants({ startDate: new Date('2026-06-10T08:00:00Z') }, keys)).toEqual({
      startDate: '2026-06-10T08:00:00.000Z',
    });
  });
});
