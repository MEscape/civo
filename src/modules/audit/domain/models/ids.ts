import { createIdParser } from '@lib/result';
import { isUuid } from '@lib/utils';
import type { Brand } from '@lib/utils';

import { AUDIT_VALIDATION_CODES, auditFieldInvalid } from '../errors/audit-errors';

/** Unique identifier of a persisted audit entry. */
export type AuditEntryId = Brand<string, 'AuditEntryId'>;

/** The website an entry belongs to; a tenant is its website. Same brand as the website module's own. */
export type WebsiteId = Brand<string, 'WebsiteId'>;

/** A signed-in member who caused an entry. Same brand as the auth module's own. */
export type ActorId = Brand<string, 'ActorId'>;

const ACTOR_ID_MAX_LENGTH = 128;
const RESERVED_TENANT_SCOPES: ReadonlySet<string> = new Set(['platform', 'unassigned']);
const ASCII_SPACE_CODE = 0x20;
const ASCII_DEL_CODE = 0x7f;

function hasDisallowedIdChar(raw: string): boolean {
  for (let index = 0; index < raw.length; index += 1) {
    const code = raw.charCodeAt(index);
    if (code <= ASCII_SPACE_CODE || code === ASCII_DEL_CODE) {
      return true;
    }
  }
  return false;
}

/** Canonical website id predicate shared by ingestion, domain parsers, and presentation schemas. */
export function isValidWebsiteId(raw: string): boolean {
  return isUuid(raw) && !RESERVED_TENANT_SCOPES.has(raw);
}

/** Canonical actor id predicate rejecting empty, whitespace, and control-character values. */
export function isValidActorId(raw: string): boolean {
  return raw.length > 0 && raw.length <= ACTOR_ID_MAX_LENGTH && !hasDisallowedIdChar(raw);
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
  brand: toAuditEntryId,
  mapError: () => auditFieldInvalid('entryId', AUDIT_VALIDATION_CODES.idInvalid),
});

/** Brands a website id that arrived from a request, after checking its canonical shape. */
export const parseWebsiteId = createIdParser({
  isValid: isValidWebsiteId,
  brand: toWebsiteId,
  mapError: () => auditFieldInvalid('websiteId', AUDIT_VALIDATION_CODES.idInvalid),
});

/** Brands an actor id that arrived from a request (a filter in the address), after checking its shape. */
export const parseActorId = createIdParser({
  isValid: isValidActorId,
  brand: toActorId,
  mapError: () => auditFieldInvalid('actorId', AUDIT_VALIDATION_CODES.idInvalid),
});
