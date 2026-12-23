import type { Actor } from '@modules/auth/domain/models/actor';
import { toActorId } from '@modules/auth/domain/models/ids';
import type { ActorId } from '@modules/auth/domain/models/ids';
import { PLATFORM_TENANT_ID } from '@modules/auth/domain/models/tenant';

/** A platform administrator by stored membership, or by the deployment's own configuration. */
export function platformAdministrator(
  id: ActorId,
  platformAuthority: NonNullable<Actor['platformAuthority']> = 'membership',
): Actor {
  return { id, tenantId: PLATFORM_TENANT_ID, roles: ['platform_admin'], platformAuthority };
}

/** Seeds memberships: configured authority needs no stored row, so it can write to an empty table. */
export const BY_OPERATOR = {
  actor: platformAdministrator(toActorId('test-operator'), 'bootstrap'),
} as const;
