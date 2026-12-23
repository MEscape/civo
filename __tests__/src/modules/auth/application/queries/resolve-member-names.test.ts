import { describe, expect, it } from 'vitest';

import { ResolveMemberNames } from '@modules/auth/application/queries/resolve-member-names';
import { permissionDenied } from '@modules/auth/domain/errors/auth-errors';
import { decide } from '@modules/auth/domain/models/authorize';
import { toActorId, toTenantId } from '@modules/auth/domain/models/ids';
import type { Role } from '@modules/auth/domain/models/role';

import { toPage } from '@lib/pagination';
import { errAsync, okAsync } from '@lib/result';

const TENANT = toTenantId('00000000-0000-4000-8000-000000000001');
const ANNA = toActorId('anna');
const BEN = toActorId('ben');
const STRANGER = toActorId('stranger');
const ADMIN = toActorId('admin');

function world(role: Role = 'viewer', platformAuthority?: 'membership') {
  const searched: Array<readonly string[]> = [];
  const recordedDenials: unknown[] = [];
  let platformAdminCalls = 0;
  const actor = {
    id: toActorId('me'),
    tenantId: TENANT,
    roles: [role],
    ...(platformAuthority === undefined ? {} : { platformAuthority }),
  };

  const deps = {
    bootstrapAdminEmails: new Set<string>(),
    authorization: {
      requireActor: () => okAsync(actor),
      requireInTenant: (permission: Parameters<typeof decide>[1]) =>
        decide(actor, permission).isAllowed ? okAsync(actor) : errAsync(permissionDenied()),
      requireOnResource: () => errAsync(permissionDenied()),
    },
    audit: {
      record: (event: unknown) => {
        recordedDenials.push(event);
      },
    },
    members: {
      findRoles: () => okAsync([role]),
      listMembers: () =>
        okAsync({
          members: new Map<typeof ANNA, Role[]>([
            [ANNA, ['admin']],
            [BEN, ['editor']],
          ]),
          isTruncated: false,
        }),
      findTenantIdsWithRoles: () => okAsync({ tenantIds: [TENANT], isTruncated: false }),
      findMembersAmong: (actorIds: readonly string[], tenantIds: readonly string[] | null) =>
        okAsync(
          tenantIds !== null && tenantIds.length === 0
            ? []
            : actorIds.filter((id) => id === ANNA || id === BEN),
        ),
      listPlatformAdmins: () => {
        platformAdminCalls += 1;
        return okAsync({ ids: [ADMIN], isTruncated: false });
      },
    },
    directory: {
      search: (query: { ids: readonly string[]; page: { page: number; pageSize: number } }) => {
        searched.push(query.ids);
        const names: Record<string, string> = {
          anna: 'Anna Müller',
          ben: 'Ben Koch',
          admin: 'Pia Platform',
        };
        const items = query.ids.map((id) => ({
          id: toActorId(id),
          email: `${id}@example.org`,
          name: names[id] ?? id,
          emailVerified: true,
          createdAt: new Date('2026-10-01T00:00:00Z'),
        }));
        return okAsync(toPage(items, items.length, query.page));
      },
    },
  };
  return {
    deps,
    searched,
    recordedDenials,
    get platformAdminCalls() {
      return platformAdminCalls;
    },
  };
}

const run = (
  w: ReturnType<typeof world>,
  ids: readonly string[],
  scope: Parameters<ResolveMemberNames['execute']>[1] = { kind: 'website', websiteId: TENANT },
) => new ResolveMemberNames(w.deps as never).execute(ids, scope);

describe('resolving the names of members', () => {
  it('names the members asked for, and only their names', async () => {
    const w = world();

    const result = (await run(w, ['anna', 'ben']))._unsafeUnwrap();

    expect(result.names).toEqual([
      { id: 'anna', name: 'Anna Müller' },
      { id: 'ben', name: 'Ben Koch' },
    ]);
    expect(result.isTruncated).toBe(false);
    expect(w.platformAdminCalls).toBe(0);
  });

  it('counts distinct names toward the limit, so duplicates do not hide later people', async () => {
    const w = world();
    const result = (await run(w, [...Array<string>(100).fill('anna'), 'ben']))._unsafeUnwrap();
    expect(result.names.map((entry) => entry.id)).toEqual(['anna', 'ben']);
    expect(result.isTruncated).toBe(false);
  });

  it('names a person of another website for a platform administrator, whose trail spans every website', async () => {
    const w = world('platform_admin', 'membership');

    const result = (await run(w, ['anna', STRANGER]))._unsafeUnwrap();

    expect(w.searched).toEqual([['anna', 'stranger']]);
    expect(result.names.map((entry) => entry.id)).toEqual(['anna', 'stranger']);
  });

  it('never looks up someone who is not a member of the tenant', async () => {
    const w = world();

    const result = (await run(w, ['anna', STRANGER]))._unsafeUnwrap();

    expect(w.searched).toEqual([['anna']]);
    expect(result.names.map((entry) => entry.id)).toEqual(['anna']);
  });

  it('names a platform administrator, who acts in every website without being its member', async () => {
    const w = world();

    const result = (await run(w, ['anna', ADMIN]))._unsafeUnwrap();

    expect(result.names).toEqual([
      { id: 'anna', name: 'Anna Müller' },
      { id: 'admin', name: 'Pia Platform' },
    ]);
  });

  it('asks nothing of the directory when nobody asked for a name or nobody is a member', async () => {
    const w = world();

    expect((await run(w, []))._unsafeUnwrap()).toEqual({ names: [], isTruncated: false });
    expect((await run(w, [STRANGER]))._unsafeUnwrap()).toEqual({ names: [], isTruncated: false });
    expect(w.searched).toEqual([]);
  });

  it('is refused to someone who may not read the website', async () => {
    const result = await run(world('employee'), ['anna']);

    expect(result.isErr()).toBe(true);
  });

  it('refuses explicit platform scope for non-platform callers and records the denial', async () => {
    const w = world('admin');

    const result = await run(w, ['anna'], { kind: 'platform' });

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr().kind).toBe('forbidden');
    expect(w.recordedDenials).toHaveLength(1);
    expect(w.searched).toEqual([]);
  });

  it('returns no names (including platform admins) when requested websites have no authorized intersection', async () => {
    const w = world('viewer');

    const result = (
      await run(w, [ANNA, ADMIN], {
        kind: 'websites',
        websiteIds: ['00000000-0000-4000-8000-000000000099'],
      })
    )._unsafeUnwrap();

    expect(result).toEqual({ names: [], isTruncated: false });
    expect(w.platformAdminCalls).toBe(0);
    expect(w.searched).toEqual([]);
  });
});
