import { describe, expect, it, vi } from 'vitest';

import { ListReachablePermissions } from '@modules/auth/application/queries/list-reachable-permissions';
import { unauthenticated } from '@modules/auth/domain/errors/auth-errors';
import { toActorId, toTenantId } from '@modules/auth/domain/models/ids';
import type { Role, TenantRole } from '@modules/auth/domain/models/role';

import { errAsync, okAsync } from '@lib/result';

const TENANT = toTenantId('00000000-0000-4000-8000-000000000001');

function setup({
  roles = ['viewer'],
  platformAuthority,
  tenantRoles = new Map<TenantRole, boolean>(),
}: {
  readonly roles?: readonly Role[];
  readonly platformAuthority?: 'membership' | 'bootstrap';
  readonly tenantRoles?: ReadonlyMap<TenantRole, boolean>;
} = {}) {
  const findTenantIdsWithRoles = vi.fn(
    (_actorId: unknown, askedRoles: readonly TenantRole[], _limit: number) => {
      const matched = askedRoles.some((role) => tenantRoles.get(role) === true);
      return okAsync({ tenantIds: matched ? [TENANT] : [], isTruncated: false });
    },
  );
  const actor = {
    id: toActorId('actor-1'),
    tenantId: TENANT,
    roles,
    ...(platformAuthority === undefined ? {} : { platformAuthority }),
  };

  return {
    findTenantIdsWithRoles,
    query: new ListReachablePermissions({
      authorization: {
        requireActor: () => okAsync(actor),
        requireInTenant: () => errAsync(unauthenticated()),
        requireOnResource: () => errAsync(unauthenticated()),
      },
      members: { findTenantIdsWithRoles } as never,
    }),
  };
}

describe('ListReachablePermissions', () => {
  it('returns only permissions held in at least one website with limit 1 and no audit denials', async () => {
    const { query, findTenantIdsWithRoles } = setup({
      tenantRoles: new Map<TenantRole, boolean>([['viewer', true]]),
    });

    const result = (
      await query.execute(['website.read', 'audit.read', 'user.manage'])
    )._unsafeUnwrap();

    expect([...result]).toEqual(['website.read']);
    expect(findTenantIdsWithRoles).toHaveBeenCalledTimes(3);
    for (const call of findTenantIdsWithRoles.mock.calls) {
      expect(call[2]).toBe(1);
    }
  });

  it('resolves platform administrators directly from authority without querying memberships', async () => {
    const { query, findTenantIdsWithRoles } = setup({
      roles: ['platform_admin'],
      platformAuthority: 'membership',
    });

    const result = (
      await query.execute(['website.read', 'audit.read', 'user.manage'])
    )._unsafeUnwrap();

    expect([...result]).toEqual(['website.read', 'audit.read', 'user.manage']);
    expect(findTenantIdsWithRoles).not.toHaveBeenCalled();
  });

  it('deduplicates requested permissions and returns empty set for empty input', async () => {
    const { query, findTenantIdsWithRoles } = setup({
      tenantRoles: new Map<TenantRole, boolean>([['admin', true]]),
    });

    expect([...(await query.execute([]))._unsafeUnwrap()]).toEqual([]);
    expect(findTenantIdsWithRoles).not.toHaveBeenCalled();

    const result = (await query.execute(['audit.read', 'audit.read']))._unsafeUnwrap();
    expect([...result]).toEqual(['audit.read']);
    expect(findTenantIdsWithRoles).toHaveBeenCalledTimes(1);
  });

  it('propagates unauthenticated errors without querying memberships', async () => {
    const findTenantIdsWithRoles = vi.fn();
    const query = new ListReachablePermissions({
      authorization: {
        requireActor: () => errAsync(unauthenticated()),
        requireInTenant: () => errAsync(unauthenticated()),
        requireOnResource: () => errAsync(unauthenticated()),
      },
      members: { findTenantIdsWithRoles } as never,
    });

    const result = await query.execute(['website.read']);

    expect(result._unsafeUnwrapErr().kind).toBe('unauthorized');
    expect(findTenantIdsWithRoles).not.toHaveBeenCalled();
  });
});
