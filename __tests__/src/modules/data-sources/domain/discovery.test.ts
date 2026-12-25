import { describe, expect, it } from 'vitest';

import {
  DISCOVERY_LIMITS,
  discoverFromBody,
} from '@modules/data-sources/domain/discovery/discovery';

const fieldsOf = (body: unknown) => discoverFromBody(body).fields;

describe('discoverFromBody', () => {
  it('offers every field of the records with its kind and a preview', () => {
    const record = {
      title: 'Fair',
      seats: 12,
      isFree: true,
      isFull: false,
      tags: ['a', 'b'],
      note: null,
      place: { name: 'Hall', geo: { lat: 48.1 } },
    };

    expect(fieldsOf([record])).toEqual([
      { path: 'title', sampleType: 'string', sampleValue: 'Fair' },
      { path: 'seats', sampleType: 'number', sampleValue: '12' },
      { path: 'isFree', sampleType: 'boolean', sampleValue: 'true' },
      { path: 'isFull', sampleType: 'boolean', sampleValue: 'false' },
      { path: 'tags', sampleType: 'array', sampleValue: '[2 item(s)]' },
      { path: 'note', sampleType: 'null', sampleValue: 'null' },
      { path: 'place.name', sampleType: 'string', sampleValue: 'Hall' },
      { path: 'place.geo.lat', sampleType: 'number', sampleValue: '48.1' },
    ]);
  });

  it('collects fields over all sampled records, the first one naming the preview', () => {
    const { fields, sample } = discoverFromBody([{ a: 1 }, { a: 2, b: 3 }]);

    expect(fields.map(({ path, sampleValue }) => [path, sampleValue])).toEqual([
      ['a', '1'],
      ['b', '3'],
    ]);
    expect(sample).toHaveLength(2);
  });

  it('samples only the first records', () => {
    const many = Array.from({ length: 50 }, (_, index) => ({ [`field${index}`]: index }));

    expect(discoverFromBody(many).sample).toHaveLength(DISCOVERY_LIMITS.sampleSize);
    expect(fieldsOf(many)).toHaveLength(DISCOVERY_LIMITS.sampleSize);
  });

  it('never offers a key that a path cannot name safely', () => {
    const body = JSON.parse(
      '[{"":1,"a.b":1,"c[0]":1,"__proto__":{"x":1},"constructor":1,"fine":1}]',
    ) as unknown;

    expect(fieldsOf(body).map(({ path }) => path)).toEqual(['fine']);
  });

  it('cuts a long preview', () => {
    const [field] = fieldsOf([{ text: 'x'.repeat(5_000) }]);

    expect(field?.sampleValue.length).toBeLessThanOrEqual(DISCOVERY_LIMITS.maxPreviewLength);
  });

  it('offers an object nested too deeply as one field', () => {
    let nested: unknown = { end: 1 };
    for (let level = 0; level < DISCOVERY_LIMITS.maxDepth; level += 1) {
      nested = { n: nested };
    }

    expect(fieldsOf([nested])).toEqual([
      {
        path: Array.from({ length: DISCOVERY_LIMITS.maxDepth }, () => 'n').join('.'),
        sampleType: 'object',
        sampleValue: '{…}',
      },
    ]);
  });

  it('stops at the field limit, within one record and across records', () => {
    const wide = (prefix: string, length: number) =>
      Object.fromEntries(Array.from({ length }, (_, index) => [`${prefix}${index}`, index]));
    const { maxFields } = DISCOVERY_LIMITS;

    expect(fieldsOf([wide('a', maxFields + 50)])).toHaveLength(maxFields);
    expect(fieldsOf([wide('a', maxFields - 1), wide('b', 10)])).toHaveLength(maxFields);
  });

  it.each([[[]], [[null]], [['text', 5, [1]]]])('finds no field in %j', (body) => {
    expect(fieldsOf(body)).toEqual([]);
  });
});
