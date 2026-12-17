import { createIdParser } from '@lib/result';
import type { Brand } from '@lib/utils';

import { AUTH_VALIDATION_CODES, authValidationFailed, userNotFound } from '../errors/auth-errors';

import { CREDENTIAL_LIMITS } from './credentials';

/** Opaque identity of an authenticated user. Never a Better Auth type. */
export type ActorId = Brand<string, 'ActorId'>;

/** Opaque identity of a tenant. */
export type TenantId = Brand<string, 'TenantId'>;

/** Opaque identity of an invitation. */
export type InvitationId = Brand<string, 'InvitationId'>;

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

/** Rejects empty, oversized, whitespace, and control-character identifiers. */
export function isValidOpaqueId(raw: string): boolean {
  return raw.length > 0 && raw.length <= CREDENTIAL_LIMITS.idMax && !hasDisallowedIdChar(raw);
}

/**
 * Brands an id the authentication provider has already verified. Only
 * infrastructure adapters call this.
 */
export function toActorId(raw: string): ActorId {
  return raw as ActorId; // Brand constructor: the cast is only permitted here.
}

/**
 * Brands a tenant id that comes from configuration or stored data. Only
 * infrastructure adapters and the composition root call this; never pass a
 * request value. Which tenant an actor belongs to is deployment
 * configuration, so no default lives in the domain.
 */
export function toTenantId(raw: string): TenantId {
  return raw as TenantId; // Brand constructor: the cast is only permitted here.
}

/** Brands an invitation id from trusted infrastructure or stored data. */
export function toInvitationId(raw: string): InvitationId {
  return raw as InvitationId; // Brand constructor: the cast is only permitted here.
}

/** Brands an actor id that arrived from a request, after checking its shape. */
export const parseActorId = createIdParser({
  isValid: isValidOpaqueId,
  brand: toActorId,
  mapError: () => userNotFound(),
});

/** Brands an invitation id that arrived from a request, after checking its shape. */
export const parseInvitationId = createIdParser({
  isValid: isValidOpaqueId,
  brand: toInvitationId,
  mapError: () => authValidationFailed({ invitationId: [AUTH_VALIDATION_CODES.tokenInvalid] }),
});
