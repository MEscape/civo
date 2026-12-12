import { describe, expect, it, vi } from 'vitest';

import { toActorId, toTenantId } from '@modules/auth';
import { PublishRelease } from '@modules/release/application/commands/publish-release';
import type { PublishReleaseDependencies } from '@modules/release/application/release-dependencies';
import { toReleaseId, toWebsiteId } from '@modules/release/domain/models/ids';
import type {
  PublishablePage,
  PublishableWebsite,
} from '@modules/release/domain/publishing/publishable';

import { okAsync } from '@lib/result';

const actor = {
  id: toActorId('actor-1'),
  tenantId: toTenantId('tenant-1'),
  roles: ['admin' as const],
};

const websiteId = toWebsiteId('site-1');

const website: PublishableWebsite = {
  id: websiteId,
  name: 'Stadt Testburg',
  slug: 'testburg',
  description: null,
  theme: {
    colors: { primary: '#000000', secondary: '#111111', accent: '#222222' },
    typography: { headingFont: 'inter', bodyFont: 'inter' },
    radius: 'md',
    spacingScale: 'comfortable',
  },
};

const publishablePages: readonly PublishablePage[] = [
  {
    pageId: 'page-home',
    path: '',
    title: 'Home',
    status: 'ready',
    config: { root: {} },
    componentTypes: [],
    legalRequirements: ['editorial_press_mstv'],
  },
];

describe('PublishRelease', () => {
  it('fetches publishable pages once and forwards tenantId and pages to legal snapshot source', async () => {
    const listForReleasePages = vi.fn(() => okAsync(publishablePages));
    const listForReleaseMaps = vi.fn(() => okAsync([]));
    const buildForWebsite = vi.fn(() =>
      okAsync({
        snapshot: { schemaVersion: 1 },
        isPublishReady: true,
        blockingCount: 0,
      }),
    );
    const publishedAt = new Date('2026-11-15T10:00:00.000Z');

    const deps = {
      access: {
        authorizeWebsite: vi.fn(() => okAsync({ actor, websiteId })),
      },
      authorization: {
        requireAll: vi.fn(),
        canAll: vi.fn(),
      },
      rateLimiter: {
        enforce: vi.fn(() => okAsync(undefined)),
      },
      websites: {
        findById: vi.fn(() => okAsync(website)),
      },
      pages: {
        listForRelease: listForReleasePages,
        listAllPagesForMigration: vi.fn(),
        writeMigratedPages: vi.fn(),
      },
      maps: {
        listForRelease: listForReleaseMaps,
      },
      legal: {
        buildForWebsite,
      },
      components: {
        resolve: vi.fn(() => undefined),
      },
      releases: {
        findPublished: vi.fn(() => okAsync(null)),
        publish: vi.fn(() =>
          okAsync({
            id: toReleaseId('rel-1'),
            websiteId,
            releaseNumber: 1,
            status: 'published' as const,
            isActive: true,
            note: null,
            publishedBy: actor.id,
            changes: null,
            publishedAt,
            createdAt: publishedAt,
          }),
        ),
      },
      audit: {
        record: vi.fn(),
      },
      clock: {
        now: () => publishedAt,
      },
    } as unknown as PublishReleaseDependencies;

    const result = await new PublishRelease(deps).execute({ websiteId });

    expect(result.isOk()).toBe(true);
    expect(listForReleasePages).toHaveBeenCalledTimes(1);
    expect(buildForWebsite).toHaveBeenCalledTimes(1);
    expect(buildForWebsite).toHaveBeenCalledWith({
      websiteId,
      tenantId: 'tenant-1',
      websiteName: 'Stadt Testburg',
      pages: publishablePages,
    });
  });

  it('records legalChanged when draft legal snapshot differs from the previous live release', async () => {
    const publishedAt = new Date('2026-11-15T10:00:00.000Z');
    const publishMock = vi.fn(() =>
      okAsync({
        id: toReleaseId('rel-2'),
        websiteId,
        releaseNumber: 2,
        status: 'published' as const,
        isActive: true,
        note: null,
        publishedBy: actor.id,
        changes: null,
        publishedAt,
        createdAt: publishedAt,
      }),
    );

    const deps = {
      access: { authorizeWebsite: vi.fn(() => okAsync({ actor, websiteId })) },
      authorization: { requireAll: vi.fn(), canAll: vi.fn() },
      rateLimiter: { enforce: vi.fn(() => okAsync(undefined)) },
      websites: { findById: vi.fn(() => okAsync(website)) },
      pages: {
        listForRelease: vi.fn(() => okAsync(publishablePages)),
        listAllPagesForMigration: vi.fn(),
        writeMigratedPages: vi.fn(),
      },
      maps: { listForRelease: vi.fn(() => okAsync([])) },
      legal: {
        buildForWebsite: vi.fn(() =>
          okAsync({
            snapshot: { version: 1, profileSummary: { organizationName: 'New Name' } },
            isPublishReady: true,
            blockingCount: 0,
          }),
        ),
        isValidStored: () => true,
      },
      components: { resolve: vi.fn(() => undefined) },
      releases: {
        findPublished: vi.fn(() =>
          okAsync({
            id: toReleaseId('rel-1'),
            websiteId,
            releaseNumber: 1,
            status: 'published' as const,
            note: null,
            publishedBy: actor.id,
            changes: null,
            publishedAt,
            createdAt: publishedAt,
            snapshot: {
              schemaVersion: 3,
              website: { id: websiteId, name: website.name, slug: website.slug, description: null },
              theme: website.theme,
              pages: [{ path: '', title: 'Home', config: { root: {} } }],
              maps: [],
              dependencies: [],
              legal: { version: 1, profileSummary: { organizationName: 'Old Name' } },
            },
          }),
        ),
        publish: publishMock,
      },
      audit: { record: vi.fn() },
      clock: { now: () => publishedAt },
    } as unknown as PublishReleaseDependencies;

    const result = await new PublishRelease(deps).execute({ websiteId });

    expect(result.isOk()).toBe(true);
    expect(publishMock).toHaveBeenCalledWith(
      expect.objectContaining({
        changes: expect.objectContaining({ legalChanged: true }),
      }),
    );
  });

  it('blocks publishing when legal disclosures are incomplete and audits the blocked attempt', async () => {
    const publishedAt = new Date('2026-11-15T10:00:00.000Z');
    const publishMock = vi.fn();
    const auditRecord = vi.fn();

    const deps = {
      access: { authorizeWebsite: vi.fn(() => okAsync({ actor, websiteId })) },
      authorization: { requireAll: vi.fn(), canAll: vi.fn() },
      rateLimiter: { enforce: vi.fn(() => okAsync(undefined)) },
      websites: { findById: vi.fn(() => okAsync(website)) },
      pages: {
        listForRelease: vi.fn(() => okAsync(publishablePages)),
        listAllPagesForMigration: vi.fn(),
        writeMigratedPages: vi.fn(),
      },
      maps: { listForRelease: vi.fn(() => okAsync([])) },
      legal: {
        buildForWebsite: vi.fn(() =>
          okAsync({
            snapshot: { schemaVersion: 1 },
            isPublishReady: false,
            blockingCount: 2,
          }),
        ),
        isValidStored: () => true,
      },
      components: { resolve: vi.fn(() => undefined) },
      releases: {
        findPublished: vi.fn(() => okAsync(null)),
        publish: publishMock,
      },
      audit: { record: auditRecord },
      clock: { now: () => publishedAt },
    } as unknown as PublishReleaseDependencies;

    const result = await new PublishRelease(deps).execute({ websiteId });

    expect(result.isErr()).toBe(true);
    const error = result._unsafeUnwrapErr();
    expect(error.code).toBe('release.publish_blocked');
    expect(error.kind === 'validation' ? error.fieldErrors : undefined).toEqual({
      legal: ['release.validation.legal_incomplete'],
    });
    expect(publishMock).not.toHaveBeenCalled();
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'release.publish_blocked',
        fields: ['legal'],
      }),
    );
  });
});
