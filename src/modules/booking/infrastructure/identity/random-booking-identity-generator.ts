import { createHash, randomBytes, randomUUID } from 'node:crypto';

import {
  BOOKING_REFERENCE_ALPHABET,
  BOOKING_REFERENCE_LENGTH,
  toBookingReference,
} from '../../domain/models/booking-reference';
import { toBookingId } from '../../domain/models/ids';

import type { BookingReference } from '../../domain/models/booking-reference';
import type { BookingId } from '../../domain/models/ids';
import type { BookingIdentityGenerator } from '../../domain/ports/booking-identity.port';

const ALPHABET_MASK = BOOKING_REFERENCE_ALPHABET.length - 1;
const UUID_BYTE_LENGTH = 16;
const UUID_VERSION_BYTE_INDEX = 6;
const UUID_VARIANT_BYTE_INDEX = 8;
const UUID_LOW_NIBBLE_MASK = 0x0f;
const UUID_VERSION_8_BITS = 0x80;
const UUID_VARIANT_MASK = 0x3f;
const UUID_VARIANT_BITS = 0x80;
const UUID_TIME_LOW_END = 8;
const UUID_TIME_MID_END = 12;
const UUID_TIME_HI_END = 16;
const UUID_CLOCK_SEQ_END = 20;
const UUID_HEX_LENGTH = 32;

/** Formats 16 digest bytes as a canonical RFC 9562 version-8 UUID. */
function digestToUuid(bytes: Uint8Array): string {
  const copy = Uint8Array.from(bytes.subarray(0, UUID_BYTE_LENGTH));
  copy[UUID_VERSION_BYTE_INDEX] =
    ((copy[UUID_VERSION_BYTE_INDEX] ?? 0) & UUID_LOW_NIBBLE_MASK) | UUID_VERSION_8_BITS;
  copy[UUID_VARIANT_BYTE_INDEX] =
    ((copy[UUID_VARIANT_BYTE_INDEX] ?? 0) & UUID_VARIANT_MASK) | UUID_VARIANT_BITS;
  const hex = Buffer.from(copy).toString('hex');
  return [
    hex.slice(0, UUID_TIME_LOW_END),
    hex.slice(UUID_TIME_LOW_END, UUID_TIME_MID_END),
    hex.slice(UUID_TIME_MID_END, UUID_TIME_HI_END),
    hex.slice(UUID_TIME_HI_END, UUID_CLOCK_SEQ_END),
    hex.slice(UUID_CLOCK_SEQ_END, UUID_HEX_LENGTH),
  ].join('-');
}

export class RandomBookingIdentityGenerator implements BookingIdentityGenerator {
  nextId(): BookingId {
    return toBookingId(randomUUID());
  }

  idFor(parts: readonly string[]): BookingId {
    const digest = createHash('sha256').update(JSON.stringify(parts)).digest();
    return toBookingId(digestToUuid(digest));
  }

  nextReference(): BookingReference {
    let reference = '';
    for (const byte of randomBytes(BOOKING_REFERENCE_LENGTH)) {
      reference += BOOKING_REFERENCE_ALPHABET.charAt(byte & ALPHABET_MASK);
    }
    return toBookingReference(reference);
  }
}

export const randomBookingIdentityGenerator = new RandomBookingIdentityGenerator();
