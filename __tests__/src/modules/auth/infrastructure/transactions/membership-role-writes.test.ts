import { beforeEach, describe, expect, it, vi } from 'vitest';

import { toActorId, toTenantId } from '@modules/auth/domain/models/ids';
import { replaceMembershipRoles } from '@modules/auth/infrastructure/transactions/membership-role-writes';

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
    where: (arg: Filter | ((m: { id: { in: (ids: readonly string[]) => Filter } }) => Filter)) => {
      const extra =
        typeof arg === 'function'
          ? arg({ id: { in: (ids: readonly string[]) => ({ ids }) } })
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
      expectedRoles: ['admin'],
      roles: ['viewer'],
    });
    expect(demoted).toBe('last_admin');
    const removed = await replaceMembershipRoles(subject, tenant, {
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
        expectedRoles: ['editor', 'contributor', 'viewer'],
        roles: ['editor', 'employee'],
      }),
    ).toBe('updated');

    expect(state.upserted).toEqual(['employee']);
    expect(state.deleteBatches).toEqual([['contributor', 'viewer']]);
    expect([...state.stored].sort()).toEqual(['editor', 'employee']);
  });
});
