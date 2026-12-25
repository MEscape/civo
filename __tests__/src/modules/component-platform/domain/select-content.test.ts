import { describe, expect, it } from 'vitest';

import type { ContentKind } from '@modules/component-platform/domain/content/content-definitions';
import {
  needsWiderRead,
  selectContent,
} from '@modules/component-platform/domain/content/select-content';
import { selectionMomentAt } from '@modules/component-platform/domain/content/selection-moment';
import type { SelectionMoment } from '@modules/component-platform/domain/content/selection-moment';

/** The moment a visitor in a given zone opens the page. */
function momentIn(now: string, timeZone: string): SelectionMoment {
  return selectionMomentAt(new Date(now), timeZone);
}

const berlin = (now: string) => momentIn(now, 'Europe/Berlin');
const newYork = (now: string) => momentIn(now, 'America/New_York');

const event = (dates: { readonly startDate: string; readonly endDate?: string }) => ({
  id: 'e',
  title: 'Event',
  ...dates,
});
const isListed = (
  record: ReturnType<typeof event>,
  now: string,
  zone: (instant: string) => SelectionMoment = berlin,
): boolean =>
  selectContent('Event', [record], { at: zone(now), category: null, limit: 10 }).items.length === 1;

describe('which events are listed', () => {
  it('keeps a date-only event through its own day in the display zone', () => {
    const fair = event({ startDate: '2030-06-10T00:00:00.000Z' });

    expect(isListed(fair, '2030-06-10T21:59:00.000Z')).toBe(true);
    expect(isListed(fair, '2030-06-10T22:00:00.000Z')).toBe(false);
  });

  it('keeps a date-only event through its whole local day in a UTC-negative display zone', () => {
    const fair = event({ startDate: '2030-06-10T00:00:00.000Z' });

    // 2030-06-10 23:59 EDT (UTC-4) is 2030-06-11T03:59Z; local calendar date is still 2030-06-10.
    expect(isListed(fair, '2030-06-11T03:59:00.000Z', newYork)).toBe(true);
    // 2030-06-11 00:00 EDT is 2030-06-11T04:00Z; local calendar date advances to 2030-06-11.
    expect(isListed(fair, '2030-06-11T04:00:00.000Z', newYork)).toBe(false);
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
    // Also holds in UTC-negative zones without prematurely dropping on the end day.
    expect(isListed(festival, '2030-06-11T03:30:00.000Z', newYork)).toBe(true);
    expect(isListed(festival, '2030-06-11T04:30:00.000Z', newYork)).toBe(false);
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
    const isShown = (now: string, zone = berlin) =>
      selectContent('Alert', [alert], { at: zone(now), category: null, limit: 1 }).items.length;

    expect(isShown('2030-06-08T05:59:00.000Z')).toBe(0);
    expect(isShown('2030-06-10T15:00:00.000Z')).toBe(1);
    expect(isShown('2030-06-11T15:00:00.000Z')).toBe(0);
    expect(isShown('2030-06-11T03:00:00.000Z', newYork)).toBe(1);
    expect(isShown('2030-06-11T04:00:00.000Z', newYork)).toBe(0);
  });

  it('activates a date-only alert at local midnight in the display zone', () => {
    const alert = {
      id: 'a-day',
      title: 'Water shutoff',
      severity: 'warning',
      startsAt: '2030-06-10T00:00:00.000Z',
      endsAt: '2030-06-10T00:00:00.000Z',
    } as const;
    const isShown = (now: string, zone = berlin) =>
      selectContent('Alert', [alert], { at: zone(now), category: null, limit: 1 }).items.length;

    // 2030-06-09T21:59Z is 23:59 CEST on June 9 (not yet started); 22:00Z is 00:00 CEST on June 10.
    expect(isShown('2030-06-09T21:59:00.000Z')).toBe(0);
    expect(isShown('2030-06-09T22:00:00.000Z')).toBe(1);
    // In New York (UTC-4), June 10 starts at 2030-06-10T04:00Z.
    expect(isShown('2030-06-10T03:59:00.000Z', newYork)).toBe(0);
    expect(isShown('2030-06-10T04:00:00.000Z', newYork)).toBe(1);
  });

  it('shows the collection of today, also right after midnight in Berlin and in UTC-negative zones', () => {
    const collection = { id: 'w', date: '2030-06-10T00:00:00.000Z', wasteType: 'papier' };
    const isShown = (now: string, zone = berlin) =>
      selectContent('WasteCollectionEntry', [collection], {
        at: zone(now),
        category: null,
        limit: 1,
      }).items.length;

    expect(isShown('2030-06-09T22:30:00.000Z')).toBe(1);
    expect(isShown('2030-06-10T21:00:00.000Z')).toBe(1);
    expect(isShown('2030-06-10T22:30:00.000Z')).toBe(0);
    expect(isShown('2030-06-11T03:30:00.000Z', newYork)).toBe(1);
    expect(isShown('2030-06-11T04:30:00.000Z', newYork)).toBe(0);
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
