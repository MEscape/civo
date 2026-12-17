import { createIdParser } from '@lib/result';
import { isOpaqueId, isUuid, normalizeUuid } from '@lib/utils';
import type { Brand } from '@lib/utils';

import { AUDIT_VALIDATION_CODES, auditFieldInvalid } from '../errors/audit-errors';

/** Unique identifier of a persisted audit entry. */
export type AuditEntryId = Brand<string, 'AuditEntryId'>;

/** The website an entry belongs to; a tenant is its website. Same brand as the website module's own. */
export type WebsiteId = Brand<string, 'WebsiteId'>;

/** A signed-in member who caused an entry. Same brand as the auth module's own. */
export type ActorId = Brand<string, 'ActorId'>;

const ACTOR_ID_MAX_LENGTH = 128;

/** Canonical website id predicate shared by ingestion, domain parsers, and presentation schemas. */
export function isValidWebsiteId(raw: string): boolean {
  return isUuid(raw);
}

/** Canonical actor id predicate rejecting empty, whitespace, and control-character values. */
export function isValidActorId(raw: string): boolean {
  return isOpaqueId(raw, ACTOR_ID_MAX_LENGTH);
}

/** Brands an audit entry id read from storage. */
export function toAuditEntryId(raw: string): AuditEntryId {
  return raw as AuditEntryId; // Brand constructor: the cast is only permitted here.
}

/** Brands an id read from storage or handed over by a module that already checked it. */
export function toWebsiteId(raw: string): WebsiteId {
  return raw as WebsiteId; // Brand constructor: the cast is only permitted here.
}

/** Brands an id read from storage or handed over by a module that already checked it. */
export function toActorId(raw: string): ActorId {
  return raw as ActorId; // Brand constructor: the cast is only permitted here.
}

/**
 * Brands an audit entry id that arrived from a request, after checking its canonical UUID shape.
 * @keep Required by architecture/branded-id-usage for AuditEntryId; entry IDs originate from storage.
 */
export const parseAuditEntryId = createIdParser({
  isValid: isUuid,
  brand: (raw) => toAuditEntryId(normalizeUuid(raw) ?? raw),
  mapError: () => auditFieldInvalid('entryId', AUDIT_VALIDATION_CODES.idInvalid),
});

/** Brands and lowercases a website UUID that arrived from a request. */
export const parseWebsiteId = createIdParser({
  isValid: isValidWebsiteId,
  brand: (raw) => toWebsiteId(normalizeUuid(raw) ?? raw),
  mapError: () => auditFieldInvalid('websiteId', AUDIT_VALIDATION_CODES.idInvalid),
});

/** Brands an actor id that arrived from a request (a filter in the address), after checking its shape. */
export const parseActorId = createIdParser({
  isValid: isValidActorId,
  brand: toActorId,
  mapError: () => auditFieldInvalid('actorId', AUDIT_VALIDATION_CODES.idInvalid),
});
