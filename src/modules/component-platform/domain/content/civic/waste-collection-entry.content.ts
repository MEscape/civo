import { instant, text } from '../../models/field-schema';
import { CONTENT_LIMITS } from '../content-limits';
import { defineContent } from '../define-content';
import { sampleInstant } from '../sample-instant';
import { isOnOrAfterToday } from '../selection-moment';
import { compareText, label, recordId } from '../shared-fields';

/**
 * One collection date. A date is relevant through the end of its calendar day
 * in the display time zone, so today's collection still shows. The source
 * defines the collection label: Wertstoffmobil and Christbaumabfuhr must not
 * become yellow-bag collections. The `district` is the category, so a
 * component can filter on it.
 */
export const wasteCollectionEntryContent = defineContent({
  version: 2,
  shape: {
    id: recordId(),
    date: instant(),
    wasteType: text({ min: 1, max: CONTENT_LIMITS.label, trim: true }),
    district: label(),
  },
  rule: {
    isRelevant: (entry, at) => isOnOrAfterToday(entry.date, at),
    compare: (first, second) => compareText(first.date, second.date),
    categoryOf: (entry) => entry.district,
  },
}).withSample((now) => [
  {
    id: 'sample-waste-1',
    date: sampleInstant(now, { days: 2, hour: 6 }),
    wasteType: 'restmuell',
    district: 'Bezirk A',
  },
  {
    id: 'sample-waste-2',
    date: sampleInstant(now, { days: 4, hour: 6 }),
    wasteType: 'papier',
    district: 'Bezirk A',
  },
  {
    id: 'sample-waste-3',
    date: sampleInstant(now, { days: 9, hour: 6 }),
    wasteType: 'biomuell',
    district: 'Bezirk A',
  },
  {
    id: 'sample-waste-4',
    date: sampleInstant(now, { days: 12, hour: 6 }),
    wasteType: 'gelberSack',
    district: 'Bezirk A',
  },
]);
