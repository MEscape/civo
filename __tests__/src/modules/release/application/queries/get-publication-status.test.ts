import { describe, expect, it, vi } from 'vitest';

import { toActorId, toTenantId } from '@modules/auth';
import { GetPublicationStatus } from '@modules/release/application/queries/get-publication-status';
import type { PublishReleaseDependencies } from '@modules/release/application/release-dependencies';
import { toReleaseId, toWebsiteId } from '@modules/release/domain/models/ids';
import type { Release } from '@modules/release/domain/models/release';
import type {
  PublishablePage,
  PublishableWebsite,
} from '@modules/release/domain/publishing/publishable';

import { toPage } from '@lib/pagination';
import { ok, okAsync } from '@lib/result';

const actor = {
  id: toActorId('actor-1'),
  tenantId: toTenantId('tenant-1'),
  roles: ['admin' as const],
};
const websiteId = toWebsiteId('site-1');
const now = new Date('2026-11-15T10:00:00.000Z');

const website: PublishableWebsite = {
  id: websiteId,
  name: 'Stadt Testburg',
  slug: 'testburg',
  description: null,
  theme: {
    colors: { primary: '#111111', secondary: '#222222', accent: '#333333' },
    typography: { headingFont: 'inter', bodyFont: 'inter' },
    radius: 'md',
    spacingScale: 'comfortable',
  },
};

const pages: readonly PublishablePage[] = [
  {
    pageId: 'page-home',
    path: '',
    title: 'Home',
    status: 'ready',
    config: { type: 'page', children: [] },
    componentTypes: [],
    legalRequirements: [],
  },
];

describe('GetPublicationStatus', () => {
  it('tracks legalChanged separately while leaving the live release snapshot untouched', async () => {
    const frozenLegal = { schemaVersion: 1, profileSummary: { organizationName: 'Frozen Name' } };
    const draftLegal = { schemaVersion: 1, profileSummary: { organizationName: 'Draft Name' } };
    const live: Release = {
      id: toReleaseId('rel-1'),
      websiteId,
      releaseNumber: 1,
      status: 'published',
      note: null,
      changes: null,
      publishedBy: actor.id,
      publishedAt: now,
      createdAt: now,
      snapshot: {
        schemaVersion: 3,
        website: { id: websiteId, name: website.name, slug: website.slug, description: null },
        theme: website.theme,
        pages: [{ path: '', title: 'Home', config: { type: 'page', children: [] } }],
        maps: [],
        dependencies: [],
        legal: frozenLegal,
      },
    };
    const buildForWebsite = vi.fn(() =>
      okAsync({ snapshot: draftLegal, isPublishReady: false, blockingCount: 1 }),
    );

    const deps = {
      access: { authorizeWebsite: vi.fn(() => okAsync({ actor, websiteId })) },
      authorization: { requireAll: vi.fn(), canAll: vi.fn() },
      rateLimiter: { enforce: vi.fn() },
      websites: { findById: vi.fn(() => okAsync(website)) },
      releases: {
        findPublished: vi.fn(() => okAsync(live)),
        findHistory: vi.fn(() =>
          okAsync({
            ...toPage([live], 1, { page: 1, pageSize: 3 }),
            activeReleaseId: live.id,
          }),
        ),
      },
      pages: { listForRelease: vi.fn(() => okAsync(pages)), readTrees: vi.fn(() => ok([])) },
      maps: { listForRelease: vi.fn(() => okAsync([])) },
      legal: { buildForWebsite, isValidStored: () => true },
      components: { resolve: vi.fn(() => undefined) },
      audit: { record: vi.fn() },
      clock: { now: () => now },
    } as unknown as PublishReleaseDependencies;

    const changedStatus = (await new GetPublicationStatus(deps).execute(websiteId))._unsafeUnwrap();
    expect(buildForWebsite).toHaveBeenCalledWith({
      websiteId,
      tenantId: 'tenant-1',
      websiteName: 'Stadt Testburg',
      pages,
    });
    expect(changedStatus.draft.legalChanged).toBe(true);
    expect(changedStatus.draft.legalBlocked).toBe(true);
    expect(changedStatus.draft.hasChanges).toBe(true);
    expect(live.snapshot.legal).toEqual(frozenLegal);

    buildForWebsite.mockReturnValueOnce(
      okAsync({ snapshot: frozenLegal, isPublishReady: true, blockingCount: 0 }),
    );
    const syncedStatus = (await new GetPublicationStatus(deps).execute(websiteId))._unsafeUnwrap();
    expect(syncedStatus.draft.legalChanged).toBe(false);
    expect(syncedStatus.draft.legalBlocked).toBe(false);
    expect(syncedStatus.draft.hasChanges).toBe(false);
  });
});
