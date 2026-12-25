import { boolean, oneOfValues, optionalField, text, withDefault } from '../../models/field-schema';
import { defineContent } from '../define-content';

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

const OPEN_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const CLOSE_TIME_PATTERN = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/;
const TIME_LENGTH = 5;

const openTime = () =>
  optionalField(text({ max: TIME_LENGTH, pattern: OPEN_TIME_PATTERN, trim: true }));
const closeTime = () =>
  optionalField(text({ max: TIME_LENGTH, pattern: CLOSE_TIME_PATTERN, trim: true }));

/** The opening hours of one weekday, Monday first. */
export const openingHoursEntryContent = defineContent({
  shape: {
    day: oneOfValues(WEEKDAYS),
    closed: withDefault(boolean(), false),
    opensAt: openTime(),
    closesAt: closeTime(),
  },
  rule: {
    compare: (first, second) => WEEKDAYS.indexOf(first.day) - WEEKDAYS.indexOf(second.day),
  },
}).withSample(() => [
  { day: 'mon', closed: false, opensAt: '08:00', closesAt: '12:00' },
  { day: 'tue', closed: false, opensAt: '08:00', closesAt: '12:00' },
  { day: 'wed', closed: true },
  { day: 'thu', closed: false, opensAt: '08:00', closesAt: '18:00' },
  { day: 'fri', closed: false, opensAt: '08:00', closesAt: '12:00' },
  { day: 'sat', closed: true },
  { day: 'sun', closed: true },
]);
