import { createIdParser } from '@lib/result';
import { isOpaqueId, isUuid } from '@lib/utils';
import type { Brand } from '@lib/utils';

import { BOOKING_VALIDATION_CODES, fieldValidationFailed } from '../errors/booking-errors';

export type BookableServiceId = Brand<string, 'BookableServiceId'>;
export type BookingLocationId = Brand<string, 'BookingLocationId'>;
export type BookableResourceId = Brand<string, 'BookableResourceId'>;
export type BookingId = Brand<string, 'BookingId'>;
export type WebsiteId = Brand<string, 'WebsiteId'>;
export type ActorMessageId = Brand<string, 'ActorMessageId'>;
export type ActorId = Brand<string, 'ActorId'>;

export function toBookableServiceId(raw: string): BookableServiceId {
  return raw as BookableServiceId;
}

export function toBookingLocationId(raw: string): BookingLocationId {
  return raw as BookingLocationId;
}

export function toBookableResourceId(raw: string): BookableResourceId {
  return raw as BookableResourceId;
}

export function toBookingId(raw: string): BookingId {
  return raw as BookingId;
}

export function toWebsiteId(raw: string): WebsiteId {
  return raw as WebsiteId;
}

export function toActorMessageId(raw: string): ActorMessageId {
  return raw as ActorMessageId;
}

export function toActorId(raw: string): ActorId {
  return raw as ActorId;
}

/** Deterministic code-unit order for tie-breaking independent of machine locale. */
export function compareIds(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

/** Canonical hyphenated UUID length (`xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`). */
export const BOOKING_ID_MAX_LENGTH = 36;

const ID_INVALID = BOOKING_VALIDATION_CODES.idInvalid;
const ACTOR_ID_MAX_LENGTH = 128;

/**
 * Parser for the UUID ids a request names. PostgreSQL stores them as lowercase text, so another
 * spelling of the same id is brought to that form instead of matching no row.
 */
const uuidParser = <T>(field: string, brand: (raw: string) => T) =>
  createIdParser({
    isValid: isUuid,
    brand: (raw) => brand(raw.toLowerCase()),
    mapError: () => fieldValidationFailed(field, ID_INVALID),
  });

export const parseBookableServiceId = uuidParser('serviceId', toBookableServiceId);
export const parseBookingLocationId = uuidParser('locationId', toBookingLocationId);
export const parseBookableResourceId = uuidParser('resourceId', toBookableResourceId);
export const parseWebsiteId = uuidParser('websiteId', toWebsiteId);
export const parseBookingId = uuidParser('bookingId', toBookingId);
export const parseActorMessageId = uuidParser('messageId', toActorMessageId);

export const parseActorId = createIdParser({
  isValid: (raw) => isOpaqueId(raw, ACTOR_ID_MAX_LENGTH),
  brand: toActorId,
  mapError: () => fieldValidationFailed('actorId', ID_INVALID),
});
