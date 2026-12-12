import { createIdParser } from '@lib/result';
import type { Brand } from '@lib/utils';

import { LEGAL_VALIDATION_CODES, legalInvalidInput } from '../errors/legal-errors';

/** Opaque reference to the website that owns a legal profile. */
export type WebsiteId = Brand<string, 'WebsiteId'>;

/** Opaque identity of a stored legal profile row. */
export type LegalProfileId = Brand<string, 'LegalProfileId'>;

const ID_MAX_LENGTH = 128;

function isValidId(raw: string): boolean {
  return raw.length > 0 && raw.length <= ID_MAX_LENGTH;
}

/**
 * Brands a website id read from storage or trusted internal records.
 * Request values go through `parseWebsiteId`.
 */
export function toWebsiteId(raw: string): WebsiteId {
  return raw as WebsiteId; // Brand constructor: the cast is only permitted here.
}

/**
 * Brands a legal profile id read from storage.
 * Request values go through `parseLegalProfileId`.
 */
export function toLegalProfileId(raw: string): LegalProfileId {
  return raw as LegalProfileId; // Brand constructor: the cast is only permitted here.
}

/** Brands a website id that arrived from a request, after checking its shape. */
export const parseWebsiteId = createIdParser({
  isValid: isValidId,
  brand: toWebsiteId,
  mapError: () => legalInvalidInput({ websiteId: [LEGAL_VALIDATION_CODES.websiteIdInvalid] }),
});

/** @keep Every branded id has a validating parser for request values. */
export const parseLegalProfileId = createIdParser({
  isValid: isValidId,
  brand: toLegalProfileId,
  mapError: () => legalInvalidInput(),
});
