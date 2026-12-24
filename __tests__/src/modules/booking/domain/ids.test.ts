import { describe, expect, it } from 'vitest';

import {
  parseActorId,
  parseActorMessageId,
  parseBookableResourceId,
  parseBookableServiceId,
  parseBookingId,
  parseBookingLocationId,
  parseWebsiteId,
} from '@modules/booking/domain/models/ids';

const LOWER = 'a1b2c3d4-0000-4000-8000-00000000abcd';

describe('booking ids that arrive from a request', () => {
  it.each([
    ['serviceId', parseBookableServiceId],
    ['locationId', parseBookingLocationId],
    ['resourceId', parseBookableResourceId],
    ['websiteId', parseWebsiteId],
    ['bookingId', parseBookingId],
    ['messageId', parseActorMessageId],
  ])(
    'reads %s in the lowercase form it is stored in and names the field otherwise',
    (field, parse) => {
      expect(parse(LOWER.toUpperCase())._unsafeUnwrap()).toBe(LOWER);
      expect(parse(LOWER)._unsafeUnwrap()).toBe(LOWER);
      expect(parse('not-an-id')._unsafeUnwrapErr().fieldErrors).toEqual({
        [field]: ['booking.validation.id_invalid'],
      });
    },
  );

  it('keeps an actor id as it is and refuses one that is empty, too long or has whitespace', () => {
    expect(parseActorId('Actor-X1')._unsafeUnwrap()).toBe('Actor-X1');
    for (const raw of ['', 'a b', 'a\tb', 'a'.repeat(129)]) {
      expect(parseActorId(raw).isErr()).toBe(true);
    }
  });
});
