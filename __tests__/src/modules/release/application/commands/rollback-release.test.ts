import { describe, expect, it, vi } from 'vitest';

import { toActorId, toTenantId } from '@modules/auth';
import { RollbackRelease } from '@modules/release/application/commands/rollback-release';
import type { RollbackReleaseDependencies } from '@modules/release/application/release-dependencies';
import { toReleaseId, toWebsiteId } from '@modules/release/domain/models/ids';
import type { Release } from '@modules/release/domain/models/release';

import { okAsync } from '@lib/result';

const actor = {
  id: toActorId('actor-1'),
  tenantId: toTenantId('tenant-1'),
  roles: ['admin' as const],
};
const websiteId = toWebsiteId('site-1');
const releaseId = toReleaseId('rel-1');
const now = new Date('2026-11-15T10:00:00.000Z');

function makeRelease(legal: Release['snapshot']['legal']): Release {
  return {
    id: releaseId,
    websiteId,
    releaseNumber: 1,
    status: 'rolled_back',
    note: null,
    changes: null,
    publishedBy: actor.id,
    publishedAt: now,
    createdAt: now,
    snapshot: {
      schemaVersion: 3,
      website: { id: websiteId, name: 'Testburg', slug: 'testburg', description: null },
      theme: {
        colors: { primary: '#111111', secondary: '#222222', accent: '#333333' },
        typography: { headingFont: 'inter', bodyFont: 'inter' },
        radius: 'md',
        spacingScale: 'comfortable',
      },
      pages: [{ path: '', title: 'Home', config: { children: [] } }],
      maps: [],
      dependencies: [],
      legal,
    },
  };
}

function makeDeps(release: Release, isValidStored: (raw: unknown) => boolean) {
  const activate = vi.fn(() =>
    okAsync({
      release: { ...release, status: 'published' as const, isActive: true },
      previousReleaseId: toReleaseId('rel-2'),
    }),
  );
  const auditRecord = vi.fn();

  const deps = {
    access: { authorizeWebsite: vi.fn(() => okAsync({ actor, websiteId })) },
    authorization: { requireAll: vi.fn(), canAll: vi.fn() },
    rateLimiter: { enforce: vi.fn(() => okAsync(undefined)) },
    websites: { findById: vi.fn() },
    releases: {
      findById: vi.fn(() => okAsync(release)),
      activate,
    },
    audit: { record: auditRecord },
    legal: { isValidStored },
  } as unknown as RollbackReleaseDependencies;

  return { deps, activate, auditRecord };
}

describe('RollbackRelease', () => {
  it('refuses rollback when stored snapshot.legal fails integrity validation', async () => {
    const release = makeRelease({ corrupted: true });
    const { deps, activate } = makeDeps(release, () => false);

    const result = await new RollbackRelease(deps).execute({ websiteId, releaseId });

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.code).toBe('release.snapshot_corrupted');
    }
    expect(activate).not.toHaveBeenCalled();
  });

  it('activates a release with a valid stored legal snapshot', async () => {
    const release = makeRelease({ version: 1, ok: true });
    const isValidStored = vi.fn(() => true);
    const { deps, activate, auditRecord } = makeDeps(release, isValidStored);

    const result = await new RollbackRelease(deps).execute({ websiteId, releaseId });

    expect(result.isOk()).toBe(true);
    expect(isValidStored).toHaveBeenCalledWith({ version: 1, ok: true });
    expect(activate).toHaveBeenCalledTimes(1);
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'release.rolled_back' }),
    );
  });
});
