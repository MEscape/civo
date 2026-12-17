import { beforeEach, describe, expect, it, vi } from 'vitest';

import { toWebsiteId } from '@modules/audit/domain/models/ids';
import { PrismaAuditTrailRepository } from '@modules/audit/infrastructure/prisma/prisma-audit-trail.repository';

const dbState = vi.hoisted(
  (): {
    aggregateResult: unknown;
    allResult: unknown[];
    deleteCount: number;
    rawRows: unknown[];
  } => ({
    aggregateResult: { total: 0 },
    allResult: [],
    deleteCount: 0,
    rawRows: [],
  }),
);

vi.mock('@lib/db', () => {
  const chain = (): Record<string, unknown> => ({
    where: () => chain(),
    select: () => chain(),
    groupBy: () => chain(),
    orderBy: () => chain(),
    limit: () => chain(),
    offset: () => chain(),
    aggregate: async () => dbState.aggregateResult,
    all: async () => dbState.allResult,
    deleteAndCount: async () => dbState.deleteCount,
    create: async () => ({ id: '00000000-0000-4000-8000-000000000099' }),
  });
  return {
    createPersistenceFailures: () => ({
      infraOnly: (op: string) => (cause: unknown) => ({
        kind: 'infrastructure' as const,
        code: 'audit.persistence_failed',
        message: `Failed ${op}`,
        cause,
      }),
    }),
    dateToInstant: (date: Date) => date.toISOString(),
    toJsonValue: (value: unknown) => value,
    db: {
      orm: { public: { AuditEntry: chain() } },
      raw: { sql: () => ({ returnsRow: () => ({ build: () => ({}) }) }) },
      runtime: () => ({ query: async () => dbState.rawRows }),
    },
  };
});

const SITE = toWebsiteId('00000000-0000-4000-8000-000000000001');
const SCOPE = { kind: 'website', websiteId: SITE } as const;

beforeEach(() => {
  dbState.aggregateResult = { total: 0 };
  dbState.allResult = [];
  dbState.deleteCount = 0;
  dbState.rawRows = [];
});

describe('PrismaAuditTrailRepository', () => {
  it('computes countByType truncation after filtering invalid sources', async () => {
    dbState.aggregateResult = [
      { source: 'auth', type: 'invitation.created', count: 3 },
      { source: 'unknown_future_source', type: 'x.y', count: 1 },
      { source: 'booking', type: 'booking.created', count: 2 },
    ];
    const repo = new PrismaAuditTrailRepository();

    const result = (
      await repo.countByType(SCOPE, { actor: null, since: null, onlyWarnings: false }, 2)
    )._unsafeUnwrap();

    expect(result.items).toEqual([
      { source: 'auth', type: 'invitation.created', count: 3 },
      { source: 'booking', type: 'booking.created', count: 2 },
    ]);
    expect(result.isTruncated).toBe(false);
  });

  it('computes listMemberIds truncation after filtering invalid actor ids', async () => {
    dbState.aggregateResult = [
      { actorId: 'actor-1', count: 1 },
      { actorId: '', count: 1 },
      { actorId: 'actor-2', count: 1 },
    ];
    const repo = new PrismaAuditTrailRepository();

    const result = (await repo.listMemberIds(SCOPE, 2))._unsafeUnwrap();

    expect(result.items).toEqual(['actor-1', 'actor-2']);
    expect(result.isTruncated).toBe(false);
  });

  it('marks countByType and listMemberIds truncated when valid rows exceed limit', async () => {
    dbState.aggregateResult = [
      { actorId: 'actor-1', count: 1 },
      { actorId: 'actor-2', count: 1 },
      { actorId: 'actor-3', count: 1 },
    ];
    const repo = new PrismaAuditTrailRepository();

    const result = (await repo.listMemberIds(SCOPE, 2))._unsafeUnwrap();

    expect(result.items).toEqual(['actor-1', 'actor-2']);
    expect(result.isTruncated).toBe(true);
  });

  it('deletes entries older than cutoff and returns removed count', async () => {
    dbState.deleteCount = 7;
    const repo = new PrismaAuditTrailRepository();

    expect((await repo.deleteOlderThan(new Date('2026-01-01T00:00:00Z')))._unsafeUnwrap()).toBe(7);
  });
});
