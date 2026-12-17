import { createIdParser } from '@lib/result';
import { isUuid } from '@lib/utils';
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

export { isUuid };

const ID_INVALID = BOOKING_VALIDATION_CODES.idInvalid;
const ACTOR_ID_MAX_LENGTH = 128;
const ASCII_SPACE_CODE = 0x20;
const ASCII_DEL_CODE = 0x7f;

function isValidActorId(raw: string): boolean {
  if (raw.length === 0 || raw.length > ACTOR_ID_MAX_LENGTH) {
    return false;
  }
  for (let index = 0; index < raw.length; index += 1) {
    const code = raw.charCodeAt(index);
    if (code <= ASCII_SPACE_CODE || code === ASCII_DEL_CODE) {
      return false;
    }
  }
  return true;
}

export const parseBookableServiceId = createIdParser({
  isValid: isUuid,
  brand: toBookableServiceId,
  mapError: () => fieldValidationFailed('serviceId', ID_INVALID),
});

export const parseBookingLocationId = createIdParser({
  isValid: isUuid,
  brand: toBookingLocationId,
  mapError: () => fieldValidationFailed('locationId', ID_INVALID),
});

export const parseBookableResourceId = createIdParser({
  isValid: isUuid,
  brand: toBookableResourceId,
  mapError: () => fieldValidationFailed('resourceId', ID_INVALID),
});

export const parseWebsiteId = createIdParser({
  isValid: isUuid,
  brand: toWebsiteId,
  mapError: () => fieldValidationFailed('websiteId', ID_INVALID),
});

export const parseBookingId = createIdParser({
  isValid: isUuid,
  brand: toBookingId,
  mapError: () => fieldValidationFailed('bookingId', ID_INVALID),
});

export const parseActorMessageId = createIdParser({
  isValid: isUuid,
  brand: toActorMessageId,
  mapError: () => fieldValidationFailed('messageId', ID_INVALID),
});

export const parseActorId = createIdParser({
  isValid: isValidActorId,
  brand: toActorId,
  mapError: () => fieldValidationFailed('actorId', ID_INVALID),
});
