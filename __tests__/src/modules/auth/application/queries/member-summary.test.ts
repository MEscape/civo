import { describe, expect, it } from 'vitest';

import type { Actor, AuthorizationService } from '@modules/auth';
import { GetMemberSummary } from '@modules/auth/application/queries/get-member-summary';
import { actorHasPermission } from '@modules/auth/domain/models/authorize';
import { toActorId, toTenantId } from '@modules/auth/domain/models/ids';
import type { Role, TenantRole } from '@modules/auth/domain/models/role';
import { PLATFORM_TENANT_ID } from '@modules/auth/domain/models/tenant';

import { forbiddenError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';

const NOW = new Date('2026-10-16T12:00:00Z');
const SITE_1 = '00000000-0000-4000-8000-000000000001';
const SITE_2 = '00000000-0000-4000-8000-000000000002';

const authorizationFor = (actor: Actor): AuthorizationService => ({
  requireActor: () => okAsync(actor),
  requireInTenant: (permission) =>
    actorHasPermission(actor, permission)
      ? okAsync(actor)
      : errAsync(forbiddenError('auth.permission_denied', 'Not allowed.')),
  requireOnResource: () => errAsync(forbiddenError('auth.permission_denied', 'Not allowed.')),
});

function run({
  actorTenantId = toTenantId(SITE_1),
  actorRoles = ['admin'] as readonly Role[],
  rolesByTenant = new Map<string, readonly TenantRole[]>([[SITE_1, ['admin']]]),
  targetTenantId = SITE_1,
}: {
  actorTenantId?: ReturnType<typeof toTenantId>;
  actorRoles?: readonly Role[];
  rolesByTenant?: ReadonlyMap<string, readonly TenantRole[]>;
  targetTenantId?: string;
} = {}) {
  const asked: string[] = [];
  const auditEvents: Array<{ readonly type: string }> = [];
  const deps = {
    authorization: authorizationFor({
      id: toActorId('actor-1'),
      tenantId: actorTenantId,
      roles: actorRoles,
    }),
    audit: { record: (event: { readonly type: string }) => auditEvents.push(event) },
    members: {
      findRoles: (_actorId: string, tenantId: string) => okAsync(rolesByTenant.get(tenantId) ?? []),
      countMembers: (tenantId: string) => {
        asked.push(tenantId);
        return okAsync({
          members: 3,
          byRole: new Map<TenantRole, number>([
            ['admin', 1],
            ['editor', 2],
            ['employee', 1],
          ]),
        });
      },
    },
    invitations: {
      countOpen: (tenantId: string, now: Date) => {
        asked.push(`${tenantId}@${now.toISOString()}`);
        return okAsync(2);
      },
    },
    clock: { now: () => NOW },
  };
  return {
    result: new GetMemberSummary(deps as never).execute(targetTenantId),
    asked,
    auditEvents,
  };
}

describe('the member summary', () => {
  it('counts the people of the named website, every role listed, and the open invitations', async () => {
    const { result, asked } = run();

    expect((await result)._unsafeUnwrap()).toEqual({
      members: 3,
      byRole: [
        { role: 'admin', count: 1 },
        { role: 'editor', count: 2 },
        { role: 'contributor', count: 0 },
        { role: 'viewer', count: 0 },
        { role: 'employee', count: 1 },
      ],
      openInvitations: 2,
    });
    expect(asked).toEqual([SITE_1, `${SITE_1}@${NOW.toISOString()}`]);
  });

  it('authorizes an explicit website target independently of the ambient tenant scope', async () => {
    const { result, asked } = run({
      actorTenantId: PLATFORM_TENANT_ID,
      actorRoles: ['platform_admin'],
      targetTenantId: SITE_2.toUpperCase(),
    });

    expect((await result).isOk()).toBe(true);
    expect(asked).toEqual([SITE_2, `${SITE_2}@${NOW.toISOString()}`]);
  });

  it('refuses the reserved platform scope as a target', async () => {
    const { result, asked } = run({
      actorTenantId: PLATFORM_TENANT_ID,
      actorRoles: ['platform_admin'],
      targetTenantId: PLATFORM_TENANT_ID,
    });

    expect((await result)._unsafeUnwrapErr().kind).toBe('validation');
    expect(asked).toEqual([]);
  });

  it('is refused to someone who may not see the members', async () => {
    const { result, asked } = run({
      actorRoles: ['editor'],
      rolesByTenant: new Map([[SITE_1, ['editor']]]),
    });

    expect((await result)._unsafeUnwrapErr().kind).toBe('forbidden');
    expect(asked).toEqual([]);
  });
});
