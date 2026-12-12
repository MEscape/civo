import { describe, expect, it } from 'vitest';

import { toWebsiteId } from '@modules/release/domain/models/ids';
import type { ReleaseSnapshot } from '@modules/release/domain/models/release-snapshot';
import {
  toRelease,
  toReleaseSummary,
  toStoredSnapshot,
} from '@modules/release/infrastructure/prisma/release-record-mapper';
import type { ReleaseRecord } from '@modules/release/infrastructure/prisma/release-record-mapper';

import { dateToInstant } from '@lib/db';

const AT = dateToInstant(new Date('2026-10-30T12:00:00.000Z'));

const SNAPSHOT: ReleaseSnapshot = {
  schemaVersion: 3,
  website: { id: toWebsiteId('w1'), name: 'Town', slug: 'town', description: null },
  theme: {
    colors: { primary: '#111111', secondary: '#222222', accent: '#333333' },
    typography: { headingFont: 'Inter', bodyFont: 'Inter' },
    radius: 'md',
    spacingScale: 'comfortable',
  },
  pages: [{ path: '', title: 'Home', config: { children: [] } }],
  maps: [
    {
      id: 'm1',
      name: 'Buildings',
      description: 'Civic buildings',
      settings: { isPublic: true, layers: [{ datasetId: 'd1', label: 'Buildings' }] },
    },
  ],
  dependencies: [],
  legal: { schemaVersion: 1, consentConfig: { requiresConsentBanner: false } },
};

function recordOf(snapshot: unknown, changes: unknown = null): ReleaseRecord {
  return {
    id: 'r1',
    websiteId: 'w1',
    releaseNumber: 1,
    status: 'PUBLISHED',
    note: null,
    changes,
    publishedBy: null,
    publishedAt: AT,
    createdAt: AT,
    snapshot,
  };
}

describe('release record mapper', () => {
  it('round trips frozen maps and legal snapshot through the stored snapshot', () => {
    const release = toRelease(recordOf(toStoredSnapshot(SNAPSHOT)));

    expect(release.isOk() && release.value.snapshot).toEqual(SNAPSHOT);
  });

  it.each([
    ['a version this build does not know', { ...toStoredSnapshot(SNAPSHOT), schemaVersion: 4 }],
    ['an obsolete schema version', { ...toStoredSnapshot(SNAPSHOT), schemaVersion: 2 }],
    ['maps of the wrong shape', { ...toStoredSnapshot(SNAPSHOT), maps: [{ id: 1 }] }],
    [
      'a snapshot without legal disclosures',
      (() => {
        const { legal: _legal, ...rest } = toStoredSnapshot(SNAPSHOT);
        return rest;
      })(),
    ],
    ['a snapshot with non-object legal field', { ...toStoredSnapshot(SNAPSHOT), legal: 'bad' }],
  ])('refuses %s as damaged', (_name, snapshot) => {
    expect(toRelease(recordOf(snapshot)).isErr()).toBe(true);
  });

  it('keeps complete change summaries and reads incomplete ones as absent', () => {
    const pageChanges = [{ path: '', title: 'Home', kind: 'added' }];
    const complete = toReleaseSummary(
      recordOf(null, {
        pageChanges,
        mapChanges: [{ id: 'm1', name: 'Buildings', kind: 'added' }],
        websiteChanged: false,
        themeChanged: false,
        legalChanged: true,
      }),
    );
    const incomplete = toReleaseSummary(
      recordOf(null, { pageChanges, websiteChanged: false, themeChanged: false }),
    );

    expect(complete.changes?.mapChanges).toEqual([{ id: 'm1', name: 'Buildings', kind: 'added' }]);
    expect(complete.changes?.legalChanged).toBe(true);
    expect(incomplete.changes).toBeNull();
  });
});
