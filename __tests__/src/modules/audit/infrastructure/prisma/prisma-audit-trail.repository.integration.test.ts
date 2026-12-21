/**
 * Real PostgreSQL verification for `PrismaAuditTrailRepository`: scope isolation, ordering,
 * facet truncation, UTC daily aggregation SQL, and retention pruning.
 * Run with `npm run test:integration` against a migrated database.
 */
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  PLATFORM_AUDIT_SCOPE,
  websiteAuditScope,
  websitesAuditScope,
} from '@modules/audit/domain/models/audit-scope';
import { toActorId, toWebsiteId } from '@modules/audit/domain/models/ids';
import { UNFILTERED_AUDIT_CRITERIA } from '@modules/audit/domain/ports/audit-trail.repository';
import { PrismaAuditTrailRepository } from '@modules/audit/infrastructure/prisma/prisma-audit-trail.repository';

import { db, disconnectDb } from '@lib/db';

describe('PrismaAuditTrailRepository (real Postgres)', () => {
  const siteA = randomUUID();
  const siteB = randomUUID();
  const websiteA = toWebsiteId(siteA);
  const websiteB = toWebsiteId(siteB);
  const actorA = toActorId(`it-audit-a-${siteA.slice(0, 8)}`);
  const actorB = toActorId(`it-audit-b-${siteB.slice(0, 8)}`);
  const repo = new PrismaAuditTrailRepository();

  beforeAll(async () => {
    await Promise.all([
      db.orm.public.Website.create({
        id: siteA,
        tenantId: siteA,
        name: 'Audit Integration A',
        slug: `it-audit-a-${siteA.slice(0, 8)}`,
        templateKey: 'civic',
      }),
      db.orm.public.Website.create({
        id: siteB,
        tenantId: siteB,
        name: 'Audit Integration B',
        slug: `it-audit-b-${siteB.slice(0, 8)}`,
        templateKey: 'civic',
      }),
    ]);
  });

  afterAll(async () => {
    await db.orm.public.Website.where((site) => site.id.in([siteA, siteB])).deleteAndCount();
    await disconnectDb();
  });

  it('appends, scopes, orders, counts facets, aggregates UTC days, and prunes old entries', async () => {
    const oldDay = new Date('1970-01-02T10:00:00.000Z');
    const day1 = new Date('2026-04-01T10:00:00.000Z');
    const day2Warn = new Date('2026-04-02T23:30:00.000Z');
    const day2Info = new Date('2026-04-02T08:00:00.000Z');

    const appends = await Promise.all([
      repo.append({
        websiteId: websiteA,
        source: 'website',
        type: 'website.created',
        severity: 'info',
        actor: { kind: 'member', id: actorA },
        details: { templateKey: 'civic' },
        occurredAt: oldDay,
      }),
      repo.append({
        websiteId: websiteA,
        source: 'website',
        type: 'website.updated',
        severity: 'info',
        actor: { kind: 'member', id: actorA },
        details: { changedFields: ['name'] },
        occurredAt: day1,
      }),
      repo.append({
        websiteId: websiteA,
        source: 'auth',
        type: 'authorization.denied',
        severity: 'warn',
        actor: { kind: 'member', id: actorB },
        details: { permission: 'audit.read', reason: 'permission_missing' },
        occurredAt: day2Warn,
      }),
      repo.append({
        websiteId: websiteA,
        source: 'booking',
        type: 'booking.confirmed',
        severity: 'info',
        actor: { kind: 'visitor' },
        details: { bookingId: 'b-1' },
        occurredAt: day2Info,
      }),
      repo.append({
        websiteId: websiteB,
        source: 'map',
        type: 'map.created',
        severity: 'info',
        actor: { kind: 'member', id: actorA },
        details: { version: 1 },
        occurredAt: day2Warn,
      }),
    ]);
    for (const outcome of appends) {
      expect(outcome.isOk()).toBe(true);
    }

    const single = (
      await repo.list(websiteAuditScope(websiteA), UNFILTERED_AUDIT_CRITERIA, {
        page: 1,
        pageSize: 10,
      })
    )._unsafeUnwrap();
    expect(single.total).toBe(4);
    expect(single.items.map((entry) => entry.type)).toEqual([
      'authorization.denied',
      'booking.confirmed',
      'website.updated',
      'website.created',
    ]);

    const allowlist = websitesAuditScope([websiteA, websiteB]);
    if (allowlist === null) {
      throw new Error('Expected nonempty website allowlist scope.');
    }
    const combined = (
      await repo.list(allowlist, UNFILTERED_AUDIT_CRITERIA, { page: 1, pageSize: 10 })
    )._unsafeUnwrap();
    expect(combined.total).toBe(5);

    const platform = (
      await repo.list(
        PLATFORM_AUDIT_SCOPE,
        { ...UNFILTERED_AUDIT_CRITERIA, onlyWarnings: true, actor: { kind: 'member', id: actorB } },
        { page: 1, pageSize: 10 },
      )
    )._unsafeUnwrap();
    expect(platform.items.some((entry) => entry.websiteId === websiteA)).toBe(true);

    const facets = (
      await repo.countByType(
        websiteAuditScope(websiteA),
        { actor: null, since: null, onlyWarnings: false },
        2,
      )
    )._unsafeUnwrap();
    expect(facets.items).toHaveLength(2);
    expect(facets.isTruncated).toBe(true);

    const members = (await repo.listMemberIds(websiteAuditScope(websiteA), 1))._unsafeUnwrap();
    expect(members.items).toHaveLength(1);
    expect(members.isTruncated).toBe(true);

    const perDay = (
      await repo.countPerDay(websiteA, new Date('2026-04-01T00:00:00.000Z'))
    )._unsafeUnwrap();
    expect(perDay).toEqual([
      { day: '2026-04-01', total: 1, warnings: 0 },
      { day: '2026-04-02', total: 2, warnings: 1 },
    ]);

    const pruned = (
      await repo.deleteOlderThan(new Date('1970-01-03T00:00:00.000Z'))
    )._unsafeUnwrap();
    expect(pruned).toBeGreaterThanOrEqual(1);
    const remaining = (
      await repo.list(websiteAuditScope(websiteA), UNFILTERED_AUDIT_CRITERIA, {
        page: 1,
        pageSize: 10,
      })
    )._unsafeUnwrap();
    expect(remaining.total).toBe(3);
  });
});
