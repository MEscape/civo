/**
 * Real PostgreSQL verification for `PrismaPageRepository` and `page-writes.ts`:
 * page creation with first revision, duplicate path conflict, tenant isolation,
 * paginated reads, release reads, compare-and-swap version conflict, and revision pruning.
 * Run with `npm run test:integration` against a migrated database.
 */
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { toTenantId } from '@modules/auth';
import { BUILDER_ERROR_CODES } from '@modules/builder/domain/errors/builder-errors';
import { toPageId, toPageNodeId, toWebsiteId } from '@modules/builder/domain/models/ids';
import { PAGE_REVISION_LIMIT, createPageDraft } from '@modules/builder/domain/models/page';
import { PrismaPageRepository } from '@modules/builder/infrastructure/prisma/prisma-page.repository';

import { db, disconnectDb } from '@lib/db';

describe('PrismaPageRepository (real Postgres)', () => {
  const siteA = randomUUID();
  const siteB = randomUUID();
  const missingSite = randomUUID();
  const tenantA = toTenantId(siteA);
  const tenantB = toTenantId(siteB);
  const websiteA = toWebsiteId(siteA);
  const websiteB = toWebsiteId(siteB);
  const fixedNow = new Date('2026-04-02T12:00:00.000Z');
  const repo = new PrismaPageRepository({ now: () => fixedNow });

  beforeAll(async () => {
    await Promise.all([
      db.orm.public.Website.create({
        id: siteA,
        tenantId: siteA,
        name: 'Builder Integration A',
        slug: `it-builder-a-${siteA.slice(0, 8)}`,
        templateKey: 'civic',
      }),
      db.orm.public.Website.create({
        id: siteB,
        tenantId: siteB,
        name: 'Builder Integration B',
        slug: `it-builder-b-${siteB.slice(0, 8)}`,
        templateKey: 'civic',
      }),
    ]);
  });

  afterAll(async () => {
    await db.orm.public.Website.where((site) => site.id.in([siteA, siteB])).deleteAndCount();
    await disconnectDb();
  });

  it('creates pages with initial revision, enforces path uniqueness, and isolates tenants', async () => {
    const draftHome = createPageDraft({
      websiteId: siteA,
      path: '',
      title: 'Home',
    })._unsafeUnwrap();
    const draftAbout = createPageDraft({
      websiteId: siteA,
      path: 'about',
      title: 'About',
    })._unsafeUnwrap();
    const draftMissingSite = createPageDraft({
      websiteId: missingSite,
      path: 'missing',
      title: 'Missing',
    })._unsafeUnwrap();

    const createdHome = (
      await repo.create({ tenantId: tenantA, draft: draftHome })
    )._unsafeUnwrap();
    const createdAbout = (
      await repo.create({ tenantId: tenantA, draft: draftAbout })
    )._unsafeUnwrap();

    expect(createdHome.version).toBe(1);
    expect((await repo.findById(createdHome.id, tenantA))._unsafeUnwrap()?.config).toEqual({
      type: 'page',
      children: [],
    });

    // Duplicate path on same website maps to pagePathTaken conflict.
    const duplicate = await repo.create({ tenantId: tenantA, draft: draftAbout });
    expect(duplicate._unsafeUnwrapErr().code).toBe(BUILDER_ERROR_CODES.pagePathTaken);

    // Non-existent or foreign tenant's website maps to websiteNotFound.
    const foreignSite = await repo.create({ tenantId: tenantA, draft: draftMissingSite });
    expect(foreignSite._unsafeUnwrapErr().code).toBe(BUILDER_ERROR_CODES.websiteNotFound);

    // Tenant isolation: tenant B cannot see tenant A's page.
    expect((await repo.findById(createdHome.id, tenantB))._unsafeUnwrap()).toBeNull();
    expect((await repo.findSummaryById(createdHome.id, tenantB))._unsafeUnwrap()).toBeNull();
    expect((await repo.findTitles(websiteB, tenantB, [createdHome.id]))._unsafeUnwrap()).toEqual(
      [],
    );

    // Tenant A reads summaries, titles, paginated lists, and release pages accurately.
    const titles = (
      await repo.findTitles(websiteA, tenantA, [createdHome.id, createdAbout.id])
    )._unsafeUnwrap();
    expect(titles).toEqual(
      expect.arrayContaining([
        { id: createdHome.id, title: 'Home' },
        { id: createdAbout.id, title: 'About' },
      ]),
    );

    const listed = (
      await repo.listByWebsite(websiteA, tenantA, { page: 1, pageSize: 1 })
    )._unsafeUnwrap();
    expect(listed.total).toBe(2);
    expect(listed.items).toHaveLength(1);

    const releasePages = (await repo.listReleasePages(websiteA, 10))._unsafeUnwrap();
    expect(releasePages.map((entry) => entry.path)).toEqual(['', 'about']);
    expect(releasePages.every((entry) => entry.state.status === 'ready')).toBe(true);
  });

  it('enforces compare-and-swap versioning and prunes revisions beyond PAGE_REVISION_LIMIT', async () => {
    const draft = createPageDraft({
      websiteId: siteB,
      path: 'cas-test',
      title: 'CAS Test',
    })._unsafeUnwrap();
    const created = (await repo.create({ tenantId: tenantB, draft }))._unsafeUnwrap();

    const nextConfig = (label: string) => ({
      type: 'page' as const,
      children: [{ id: toPageNodeId('n1'), type: 'text', props: { body: label }, children: [] }],
    });

    // Competing concurrent saves at expectedVersion = 1: exactly one wins, one gets version conflict.
    const [first, second] = await Promise.all([
      repo.saveConfig({
        id: created.id,
        tenantId: tenantB,
        config: nextConfig('writer-1'),
        expectedVersion: 1,
      }),
      repo.saveConfig({
        id: created.id,
        tenantId: tenantB,
        config: nextConfig('writer-2'),
        expectedVersion: 1,
      }),
    ]);
    const outcomes = [first, second];
    expect(outcomes.filter((r) => r.isOk())).toHaveLength(1);
    expect(outcomes.find((r) => r.isErr())?._unsafeUnwrapErr().code).toBe(
      BUILDER_ERROR_CODES.pageVersionConflict,
    );

    // Missing page reports pageNotFound, not version conflict.
    const missingSave = await repo.saveConfig({
      id: toPageId(randomUUID()),
      tenantId: tenantB,
      config: nextConfig('ghost'),
      expectedVersion: 1,
    });
    expect(missingSave._unsafeUnwrapErr().code).toBe(BUILDER_ERROR_CODES.pageNotFound);

    // Save through PAGE_REVISION_LIMIT + 2 revisions and verify pruning keeps exactly PAGE_REVISION_LIMIT.
    let version = 2;
    for (let step = 0; step < PAGE_REVISION_LIMIT + 1; step += 1) {
      const saved = (
        await repo.saveConfig({
          id: created.id,
          tenantId: tenantB,
          config: nextConfig(`rev-${version + 1}`),
          expectedVersion: version,
        })
      )._unsafeUnwrap();
      version = saved.version;
      expect(saved.savedAt).toEqual(fixedNow);
    }

    const storedRevisions = await db.orm.public.PageConfig.where({ pageId: created.id })
      .select('version')
      .all();
    expect(storedRevisions).toHaveLength(PAGE_REVISION_LIMIT);

    const latest = (await repo.findById(created.id, tenantB))._unsafeUnwrap();
    // The save answers what it wrote without reading it back, so the stored row must agree.
    expect(latest?.version).toBe(version);
    expect(latest?.updatedAt).toEqual(fixedNow);
    expect(latest?.config.children[0]?.props['body']).toBe(`rev-${version}`);
  });
});
