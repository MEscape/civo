import { describe, expect, it } from 'vitest';

import { parseDateRange, parseStart } from '@modules/booking/application/services/request-parsing';
import { BOOKING_VALIDATION_CODES as CODES } from '@modules/booking/domain/errors/booking-errors';

describe('booking request-parsing application service', () => {
  describe('parseStart', () => {
    it('parses valid ISO string with offset into Instant', () => {
      const result = parseStart('2027-01-14T09:00:00+01:00');
      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(typeof result.value).toBe('number');
        expect(result.value).toBeGreaterThan(0);
      }
    });

    it('rejects invalid instant string', () => {
      const result = parseStart('invalid-date');
      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error.fieldErrors['start']).toContain(CODES.startInvalid);
      }
    });
  });

  describe('parseDateRange', () => {
    it('parses valid date range within maxDays', () => {
      const result = parseDateRange({ from: '2027-01-10', to: '2027-01-14' }, 7);
      expect(result.isOk()).toBe(true);
      if (result.isOk()) {
        expect(result.value).toEqual({
          from: { year: 2027, month: 1, day: 10 },
          to: { year: 2027, month: 1, day: 14 },
        });
      }
    });

    it('rejects invalid from or to dates', () => {
      const badFrom = parseDateRange({ from: 'bad', to: '2027-01-14' }, 7);
      expect(badFrom.isErr()).toBe(true);
      if (badFrom.isErr()) {
        expect(badFrom.error.fieldErrors['from']).toContain(CODES.dateRangeInvalid);
      }

      const badTo = parseDateRange({ from: '2027-01-10', to: 'bad' }, 7);
      expect(badTo.isErr()).toBe(true);
      if (badTo.isErr()) {
        expect(badTo.error.fieldErrors['to']).toContain(CODES.dateRangeInvalid);
      }
    });

    it('rejects when to is before from', () => {
      const reversed = parseDateRange({ from: '2027-01-15', to: '2027-01-10' }, 7);
      expect(reversed.isErr()).toBe(true);
      if (reversed.isErr()) {
        expect(reversed.error.fieldErrors['to']).toContain(CODES.dateRangeInvalid);
      }
    });

    it('counts both ends towards maxDays, and takes a single day', () => {
      // 1 January to 3 March is exactly 62 days.
      expect(parseDateRange({ from: '2027-01-01', to: '2027-03-03' }, 62).isOk()).toBe(true);
      expect(parseDateRange({ from: '2027-01-01', to: '2027-03-04' }, 62).isOk()).toBe(false);
      expect(parseDateRange({ from: '2027-01-11', to: '2027-01-11' }, 1).isOk()).toBe(true);
    });

    it('rejects when range exceeds maxDays', () => {
      const tooLong = parseDateRange({ from: '2027-01-01', to: '2027-01-20' }, 10);
      expect(tooLong.isErr()).toBe(true);
      if (tooLong.isErr()) {
        expect(tooLong.error.fieldErrors['to']).toContain(CODES.dateRangeTooLong);
      }
    });
  });
});
