import { describe, expect, it } from 'vitest';

import { BuildLegalReleaseSnapshot } from '@modules/legal/application/queries/build-legal-release-snapshot';

import {
  TEST_MUNICIPAL_LEGAL_PROFILE,
  TEST_TENANT_ID,
  TEST_WEBSITE_ID,
  makePageLegalSource,
  makeProfileRepository,
  makeStoredLegalProfile,
} from '../support/legal-fixtures';

describe('BuildLegalReleaseSnapshot', () => {
  const defaultSettings = {
    externalMapsAllowed: false,
    auditRetentionDays: 365,
    bookingRetentionDays: 365,
  };

  it('freezes the stored legal profile alongside page component capabilities into DE & EN snapshots', async () => {
    const repo = makeProfileRepository(
      makeStoredLegalProfile({
        organizationName: 'Gemeinde Musterhausen',
        bundesland: 'DE-NW',
        contentResponsibleName: 'Erika Mustermann',
      }),
    );
    const query = new BuildLegalReleaseSnapshot({
      profiles: repo,
      pageLegal: makePageLegalSource([
        {
          pageId: 'page-news',
          path: 'aktuelles',
          title: 'Aktuelles',
          capabilities: ['editorial_press_mstv'],
        },
      ]),
      settings: defaultSettings,
    });

    const result = await query.execute({
      websiteId: TEST_WEBSITE_ID,
      tenantId: TEST_TENANT_ID,
      websiteName: 'Gemeinde Musterhausen',
    });

    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      const { snapshot } = result.value;
      expect(snapshot.profileSummary.bundesland).toBe('DE-NW');
      expect(snapshot.activeCapabilities).toEqual(['editorial_press_mstv']);
      expect(snapshot.profileSummary.supervisoryAuthorityName).toBe(
        'Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen',
      );
      expect(snapshot.documentContext.profile.contentResponsibleName).toBe('Erika Mustermann');
      expect(snapshot.documentContext.authorities.dataProtectionAuthority.shortName).toBe(
        'LDI NRW',
      );
      expect(
        snapshot.documentContext.obligations.activeCapabilities.map((c) => c.capability),
      ).toEqual(['editorial_press_mstv']);
    }
  });

  it('synthesizes a fallback draft profile when none is persisted and honors explicit page overrides', async () => {
    const query = new BuildLegalReleaseSnapshot({
      profiles: makeProfileRepository(null),
      pageLegal: makePageLegalSource([]),
      settings: defaultSettings,
    });

    const result = await query.execute({
      websiteId: TEST_WEBSITE_ID,
      tenantId: TEST_TENANT_ID,
      websiteName: 'Neue Kommune',
      pages: [
        {
          pageId: 'p1',
          path: 'termine',
          title: 'Termine',
          capabilities: ['citizen_booking_form', 'external_map_tiles'],
        },
      ],
    });

    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      const { snapshot, isPublishReady, blockingCount } = result.value;
      expect(snapshot.schemaVersion).toBe(1);
      expect(snapshot.profileSummary.organizationName).toBe('Neue Kommune');
      // External maps stay excluded from snapshot capabilities until opted in by both profile & runtime
      expect(snapshot.activeCapabilities).toEqual(['citizen_booking_form']);
      expect(isPublishReady).toBe(false);
      expect(blockingCount).toBeGreaterThan(0);
    }
  });

  it('reports isPublishReady true only when a complete legal profile is persisted', async () => {
    const completeQuery = new BuildLegalReleaseSnapshot({
      profiles: makeProfileRepository(makeStoredLegalProfile(TEST_MUNICIPAL_LEGAL_PROFILE)),
      pageLegal: makePageLegalSource([]),
      settings: defaultSettings,
    });

    const complete = (
      await completeQuery.execute({
        websiteId: TEST_WEBSITE_ID,
        tenantId: TEST_TENANT_ID,
        websiteName: 'Stadt Testburg',
        pages: [],
      })
    )._unsafeUnwrap();

    expect(complete.isPublishReady).toBe(true);
    expect(complete.blockingCount).toBe(0);

    const incompleteQuery = new BuildLegalReleaseSnapshot({
      profiles: makeProfileRepository(makeStoredLegalProfile()),
      pageLegal: makePageLegalSource([]),
      settings: defaultSettings,
    });

    const incomplete = (
      await incompleteQuery.execute({
        websiteId: TEST_WEBSITE_ID,
        tenantId: TEST_TENANT_ID,
        websiteName: 'Stadt Testburg',
        pages: [],
      })
    )._unsafeUnwrap();

    expect(incomplete.isPublishReady).toBe(false);
    expect(incomplete.blockingCount).toBeGreaterThan(0);
  });
});
