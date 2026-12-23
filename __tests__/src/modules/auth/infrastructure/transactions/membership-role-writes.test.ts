import { beforeEach, describe, expect, it, vi } from 'vitest';

import { toActorId, toTenantId } from '@modules/auth/domain/models/ids';
import {
  grantPlatformMembership,
  replaceMembershipRoles,
  revokePlatformMembership,
} from '@modules/auth/infrastructure/transactions/membership-role-writes';

import { BY_OPERATOR, platformAdministrator } from '../support/operator';

const state = vi.hoisted(() => ({
  stored: new Set<string>(),
  upserted: [] as string[],
  deleteBatches: [] as string[][],
}));

vi.mock('@lib/db', () => {
  // A transaction-scoped membership store. These tests exercise baseline comparison and exact replacement;
  // PostgreSQL lock ordering and rollback are covered by prisma-membership.integration.test.ts.
  interface Filter {
    readonly id?: string;
    readonly ids?: readonly string[];
    readonly role?: string;
  }
  const collection = (filter: Filter = {}) => ({
    select: () => collection(filter),
    limit: () => collection(filter),
    // Nobody holds a stored membership that gives authority.
    first: async () => null,
    where: (
      arg:
        Filter | ((m: Record<'id' | 'role', { in: (ids: readonly string[]) => Filter }>) => Filter),
    ) => {
      const extra =
        typeof arg === 'function'
          ? arg({ id: { in: (ids) => ({ ids }) }, role: { in: () => ({}) } })
          : arg;
      return collection({ ...filter, ...extra });
    },
    all: async () => [...state.stored].map((role) => ({ id: role, role })),
    aggregate: async () => ({ total: state.stored.has('admin') ? 1 : 0 }),
    upsert: async ({ create }: { create: { role: string } }) => {
      state.upserted.push(create.role);
      state.stored.add(create.role);
    },
    deleteAndCount: async () => {
      let toRemove: string[] = [];
      if (filter.ids !== undefined) {
        toRemove = [...filter.ids];
      } else if (filter.id !== undefined) {
        toRemove = [filter.id];
      }
      state.deleteBatches.push(toRemove);
      let count = 0;
      for (const id of toRemove) {
        if (state.stored.delete(id)) {
          count += 1;
        }
      }
      return count;
    },
  });
  const tx = {
    orm: { public: { Membership: { where: collection, select: () => collection() } } },
    query: async () => [{ id: 'site-1' }],
  };
  return {
    advisoryLock: async () => undefined,
    advisorySharedLock: async () => undefined,
    retryTransient: async (operation: () => Promise<unknown>) => operation(),
    db: {
      transaction: async (operation: (transaction: typeof tx) => Promise<unknown>) => operation(tx),
      raw: { sql: () => ({ returnsRow: () => ({ build: () => ({}) }) }) },
    },
  };
});

const subject = toActorId('person');
const tenant = toTenantId('site-1');

describe('membership role replacement baselines', () => {
  beforeEach(() => {
    state.stored.clear();
    state.upserted.length = 0;
    state.deleteBatches.length = 0;
  });

  it('reports last-administrator protection instead of a stale-edit conflict with a valid baseline', async () => {
    state.stored.add('admin');
    const demoted = await replaceMembershipRoles(subject, tenant, {
      ...BY_OPERATOR,
      expectedRoles: ['admin'],
      roles: ['viewer'],
    });
    expect(demoted).toBe('last_admin');
    const removed = await replaceMembershipRoles(subject, tenant, {
      ...BY_OPERATOR,
      expectedRoles: ['admin'],
      roles: [],
    });
    expect(removed).toBe('last_admin');
    expect([...state.stored]).toEqual(['admin']);
  });

  it('compares the roles visible to the editor while cleaning obsolete stored rows', async () => {
    state.stored.add('future_role');
    state.stored.add('viewer');

    expect(
      await replaceMembershipRoles(subject, tenant, {
        ...BY_OPERATOR,
        expectedRoles: ['viewer'],
        roles: ['editor'],
      }),
    ).toBe('updated');
    expect([...state.stored]).toEqual(['editor']);
  });

  it('still refuses a stale known-role baseline without writing', async () => {
    state.stored.add('future_role');
    state.stored.add('editor');

    expect(
      await replaceMembershipRoles(subject, tenant, {
        ...BY_OPERATOR,
        expectedRoles: ['viewer'],
        roles: ['employee'],
      }),
    ).toBe('baseline_mismatch');
    expect([...state.stored]).toEqual(['future_role', 'editor']);
  });

  it('allows explicit removal when only unknown-role rows remain', async () => {
    state.stored.add('future_role');

    expect(
      await replaceMembershipRoles(subject, tenant, {
        ...BY_OPERATOR,
        expectedRoles: [],
        roles: [],
      }),
    ).toBe('updated');
    expect([...state.stored]).toEqual([]);
  });

  it('inserts only newly added roles and batch-deletes removed roles in one query', async () => {
    state.stored.add('editor');
    state.stored.add('contributor');
    state.stored.add('viewer');

    expect(
      await replaceMembershipRoles(subject, tenant, {
        ...BY_OPERATOR,
        expectedRoles: ['editor', 'contributor', 'viewer'],
        roles: ['editor', 'employee'],
      }),
    ).toBe('updated');

    expect(state.upserted).toEqual(['employee']);
    expect(state.deleteBatches).toEqual([['contributor', 'viewer']]);
    expect([...state.stored].sort()).toEqual(['editor', 'employee']);
  });
});

describe('authority under the write lock', () => {
  beforeEach(() => {
    state.stored.clear();
    state.upserted.length = 0;
    state.deleteBatches.length = 0;
  });

  it('refuses every membership write of an actor whose stored authority is gone', async () => {
    state.stored.add('viewer');
    const revoked = { actor: platformAdministrator(toActorId('revoked')) };
    const manager = {
      actor: { id: toActorId('manager'), tenantId: tenant, roles: ['admin' as const] },
    };

    expect(await replaceMembershipRoles(subject, tenant, { ...manager, roles: ['admin'] })).toBe(
      'unauthorized',
    );
    expect(await replaceMembershipRoles(subject, tenant, { ...revoked, roles: [] })).toBe(
      'unauthorized',
    );
    expect(await grantPlatformMembership(subject, revoked)).toBe('unauthorized');
    expect(await revokePlatformMembership(subject, revoked)).toBe('unauthorized');

    expect([...state.stored]).toEqual(['viewer']);
    expect(state.upserted).toEqual([]);
    expect(state.deleteBatches).toEqual([]);
  });
});
