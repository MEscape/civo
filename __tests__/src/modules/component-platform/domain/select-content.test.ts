import { describe, expect, it } from 'vitest';

import type { ContentKind } from '@modules/component-platform/domain/content/content-definitions';
import {
  needsWiderRead,
  selectContent,
} from '@modules/component-platform/domain/content/select-content';
import type { SelectionMoment } from '@modules/component-platform/domain/content/selection-moment';

import { startOfDay } from '@lib/utils';

/** The moment a visitor in Berlin opens the page. */
function berlin(now: string): SelectionMoment {
  return { now, today: startOfDay(now, 'Europe/Berlin').toISOString() };
}

const event = (dates: { readonly startDate: string; readonly endDate?: string }) => ({
  id: 'e',
  title: 'Event',
  ...dates,
});
const isListed = (record: ReturnType<typeof event>, now: string): boolean =>
  selectContent('Event', [record], { at: berlin(now), category: null, limit: 10 }).items.length ===
  1;

describe('which events are listed', () => {
  it('keeps a date-only event through its own day in the display zone', () => {
    const fair = event({ startDate: '2030-06-10T00:00:00.000Z' });

    expect(isListed(fair, '2030-06-10T21:59:00.000Z')).toBe(true);
    expect(isListed(fair, '2030-06-10T22:00:00.000Z')).toBe(false);
  });

  it('keeps a started event without an end until the day is over', () => {
    const concert = event({ startDate: '2030-06-10T17:00:00.000Z' });

    expect(isListed(concert, '2030-06-10T19:00:00.000Z')).toBe(true);
    expect(isListed(concert, '2030-06-11T06:00:00.000Z')).toBe(false);
  });

  it('includes the whole last day when the end is only a date', () => {
    const festival = event({
      startDate: '2030-06-08T00:00:00.000Z',
      endDate: '2030-06-10T00:00:00.000Z',
    });

    expect(isListed(festival, '2030-06-10T12:00:00.000Z')).toBe(true);
    expect(isListed(festival, '2030-06-10T22:30:00.000Z')).toBe(false);
  });

  it('drops an event at its exact end time', () => {
    const meeting = event({
      startDate: '2030-06-10T15:00:00.000Z',
      endDate: '2030-06-10T17:00:00.000Z',
    });

    expect(isListed(meeting, '2030-06-10T17:00:00.000Z')).toBe(true);
    expect(isListed(meeting, '2030-06-10T17:00:01.000Z')).toBe(false);
  });
});

describe('which alerts and collections are listed', () => {
  it('keeps an alert on the day it ends, and hides it before it starts', () => {
    const alert = {
      id: 'a',
      title: 'Closed road',
      severity: 'info',
      startsAt: '2030-06-08T06:00:00.000Z',
      endsAt: '2030-06-10T00:00:00.000Z',
    } as const;
    const isShown = (now: string) =>
      selectContent('Alert', [alert], { at: berlin(now), category: null, limit: 1 }).items.length;

    expect(isShown('2030-06-08T05:59:00.000Z')).toBe(0);
    expect(isShown('2030-06-10T15:00:00.000Z')).toBe(1);
    expect(isShown('2030-06-11T15:00:00.000Z')).toBe(0);
  });

  it('shows the collection of today, also right after midnight in Berlin', () => {
    const collection = { id: 'w', date: '2030-06-10T00:00:00.000Z', wasteType: 'papier' };
    const isShown = (now: string) =>
      selectContent('WasteCollectionEntry', [collection], {
        at: berlin(now),
        category: null,
        limit: 1,
      }).items.length;

    expect(isShown('2030-06-09T22:30:00.000Z')).toBe(1);
    expect(isShown('2030-06-10T21:00:00.000Z')).toBe(1);
    expect(isShown('2030-06-10T22:30:00.000Z')).toBe(0);
  });
});

describe('needsWiderRead', () => {
  it.each<[ContentKind, string | null, boolean]>([
    ['Event', null, true],
    ['NewsItem', null, true],
    ['WasteCollectionEntry', 'Nord', true],
    ['Contact', null, false],
    ['GeoFeature', 'Parks', false],
    ['SmartCityObservation', null, false],
  ])('%s with category %s: %s', (kind, category, expected) => {
    expect(needsWiderRead(kind, category)).toBe(expected);
  });
});
