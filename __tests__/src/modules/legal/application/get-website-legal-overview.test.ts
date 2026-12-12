import { describe, expect, it } from 'vitest';

import { GetWebsiteLegalOverview } from '@modules/legal/application/queries/get-website-legal-overview';

import {
  TEST_WEBSITE_ID,
  makeLegalAccess,
  makePageLegalSource,
  makeProfileRepository,
  makeStoredLegalProfile,
} from '../support/legal-fixtures';

describe('GetWebsiteLegalOverview', () => {
  it('returns synthesized defaults with isPersisted=false when no legal row exists yet', async () => {
    const query = new GetWebsiteLegalOverview({
      access: makeLegalAccess(true),
      profiles: makeProfileRepository(null),
      pageLegal: makePageLegalSource([
        {
          pageId: 'p1',
          path: 'termine',
          title: 'Termine',
          capabilities: ['citizen_booking_form'],
        },
      ]),
      settings: { externalMapsAllowed: false, auditRetentionDays: 365, bookingRetentionDays: 120 },
    });

    const result = await query.execute(TEST_WEBSITE_ID, 'Stadt Schweinfurt');

    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.isPersistedProfile).toBe(false);
      expect(result.value.websiteName).toBe('Stadt Schweinfurt');
      expect(result.value.profile.organizationName).toBe('Stadt Schweinfurt');
      expect(result.value.evaluation.activeCapabilities.map((c) => c.capability)).toEqual([
        'citizen_booking_form',
      ]);
      expect(result.value.documentContext.profile.organizationName).toBe('Stadt Schweinfurt');
      expect(
        result.value.documentContext.obligations.activeCapabilities.map((c) => c.capability),
      ).toEqual(['citizen_booking_form']);
    }
  });

  it('returns stored legal configuration with isPersistedProfile=true and refuses unauthorized access', async () => {
    const stored = makeStoredLegalProfile({ organizationName: 'Markt Sommerhausen' });
    const authorized = new GetWebsiteLegalOverview({
      access: makeLegalAccess(true),
      profiles: makeProfileRepository(stored),
      pageLegal: makePageLegalSource([]),
      settings: { externalMapsAllowed: false, auditRetentionDays: 365, bookingRetentionDays: 365 },
    });

    const okResult = await authorized.execute(TEST_WEBSITE_ID, 'Markt Sommerhausen');
    expect(okResult.isOk()).toBe(true);
    if (okResult.isOk()) {
      expect(okResult.value.isPersistedProfile).toBe(true);
      expect(okResult.value.documentContext.profile.organizationName).toBe('Markt Sommerhausen');
      expect(okResult.value.documentContext.runtime.bookingRetentionDays).toBe(365);
    }

    const unauthorized = new GetWebsiteLegalOverview({
      access: makeLegalAccess(false),
      profiles: makeProfileRepository(stored),
      pageLegal: makePageLegalSource([]),
      settings: { externalMapsAllowed: false, auditRetentionDays: 365, bookingRetentionDays: 365 },
    });
    const denyResult = await unauthorized.execute(TEST_WEBSITE_ID);
    expect(denyResult.isErr()).toBe(true);
    if (denyResult.isErr()) {
      expect(denyResult.error.kind).toBe('forbidden');
    }
  });
});
