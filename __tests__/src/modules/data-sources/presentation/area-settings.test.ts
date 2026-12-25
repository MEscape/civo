import { describe, expect, it } from 'vitest';

import type { PaginationStrategy } from '@modules/data-sources/domain/pagination/pagination-strategy';
import { AREA_PRESETS, areaModeOf } from '@modules/data-sources/presentation/forms/area-presets';
import {
  toFormFieldErrors,
  toRestConfig,
  toRestSourceForm,
} from '@modules/data-sources/presentation/schemas/rest-source-config-schema';
import { REST_SOURCE_FORM_DEFAULTS } from '@modules/data-sources/presentation/schemas/rest-source-form-schema';

describe('the paging settings in the source form', () => {
  const PAGINATIONS = [
    { kind: 'none' },
    { kind: 'offset', limitParam: 'limit', offsetParam: 'skip', pageSize: 50 },
    { kind: 'page', pageParam: 'page', sizeParam: 'size', pageSize: 25 },
    {
      kind: 'cursor',
      cursorParam: 'after',
      nextCursorPath: 'meta.next',
      sizeParam: 'size',
      pageSize: 10,
    },
    { kind: 'next-url', nextUrlPath: 'links.next' },
  ] as const;

  it.each(PAGINATIONS)('survive an edit that changes nothing: $kind', (pagination) => {
    const form = toRestSourceForm({
      id: 's',
      websiteId: 'w',
      name: 'Places',
      kind: 'REST',
      connection: {
        baseUrl: 'https://api.example.org',
        hasHiddenUrlParts: false,
        authMode: 'NONE',
        recordsPath: 'data.items',
        // The form does not show the placement; the server keeps the stored one.
        pagination: { placement: 'query', ...pagination } as PaginationStrategy,
        spatialFilter: null,
      },
    });

    expect(form.paginationKind).toBe(pagination.kind);
    expect(toRestConfig(form)).toEqual({
      baseUrl: 'https://api.example.org',
      authMode: 'NONE',
      recordsPath: 'data.items',
      ...(pagination.kind === 'none' ? {} : { pagination }),
    });
  });

  it('leave out an empty size, and hand on one that is no number for the server to refuse', () => {
    const paged = { ...REST_SOURCE_FORM_DEFAULTS, paginationKind: 'page', pageParam: 'p' } as const;

    expect(toRestConfig(paged)['pagination']).toEqual({ kind: 'page', pageParam: 'p' });
    expect(toRestConfig({ ...paged, pageSize: 'many' })['pagination']).toMatchObject({
      pageSize: 'many',
    });
  });

  it('start empty for a source without a readable connection', () => {
    expect(
      toRestSourceForm({
        id: 's',
        websiteId: 'w',
        name: 'Places',
        kind: 'REST',
        connection: null,
      }),
    ).toEqual({ ...REST_SOURCE_FORM_DEFAULTS, name: 'Places' });
  });

  it("show the server's errors on the fields they are about", () => {
    const fieldsOf = (fieldErrors: Record<string, string[]>) =>
      toFormFieldErrors({ code: 'x', message: '', fieldErrors }).fieldErrors;

    expect(
      fieldsOf({
        name: ['a'],
        'config.baseUrl': ['b'],
        'config.pagination.kind': ['c'],
        'config.pagination.pageSize': ['d'],
      }),
    ).toEqual({ name: ['a'], baseUrl: ['b'], paginationKind: ['c'], pageSize: ['d'] });
    expect(toFormFieldErrors({ code: 'x', message: '' })).toEqual({ code: 'x', message: '' });
  });
});

describe('the area filter in the source form', () => {
  it('submits nothing when both fields are empty, and what was typed otherwise', () => {
    expect(toRestConfig(REST_SOURCE_FORM_DEFAULTS)['spatialFilter']).toBeUndefined();
    expect(
      toRestConfig({ ...REST_SOURCE_FORM_DEFAULTS, areaParam: 'bbox', areaTemplate: '{west}' })[
        'spatialFilter'
      ],
    ).toEqual({ param: 'bbox', template: '{west}' });
  });

  it("starts an edit from the stored filter, and puts the server's errors on its fields", () => {
    const form = toRestSourceForm({
      id: 's',
      websiteId: 'w',
      name: 'Places',
      kind: 'REST',
      connection: {
        baseUrl: 'https://api.example.org',
        hasHiddenUrlParts: false,
        authMode: 'NONE',
        recordsPath: null,
        pagination: { kind: 'none' },
        spatialFilter: AREA_PRESETS.ogc,
      },
    });
    expect(form).toMatchObject({
      areaParam: 'bbox',
      areaTemplate: '{west},{south},{east},{north}',
    });
    expect(
      toFormFieldErrors({
        code: 'x',
        message: '',
        fieldErrors: {
          'config.spatialFilter.param': ['a'],
          'config.spatialFilter.template': ['b'],
          'config.spatialFilter': ['c'],
        },
      }).fieldErrors,
    ).toEqual({ areaParam: ['c'], areaTemplate: ['b'] });
  });

  it('recognises a preset by its exact settings, anything else typed as other', () => {
    expect(areaModeOf('', '')).toBe('none');
    expect(areaModeOf(AREA_PRESETS.socrata.param, AREA_PRESETS.socrata.template)).toBe('socrata');
    expect(areaModeOf('where', 'mine({west})')).toBe('custom');
  });
});
