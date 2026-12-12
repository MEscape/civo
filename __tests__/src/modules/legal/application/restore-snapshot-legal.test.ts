import { describe, expect, it } from 'vitest';

import { restoreSnapshotLegal } from '@modules/legal/application/services/restore-snapshot-legal';
import { toSnapshotLegal } from '@modules/legal/application/services/snapshot-legal-mapper';

import { makeStoredLegalProfile, TEST_MUNICIPAL_LEGAL_PROFILE } from '../support/legal-fixtures';

describe('restoreSnapshotLegal', () => {
  const validSnapshot = toSnapshotLegal({
    profile: makeStoredLegalProfile(TEST_MUNICIPAL_LEGAL_PROFILE),
    pages: [
      {
        pageId: 'p1',
        path: 'buergerservice',
        title: 'Bürgerservice',
        capabilities: ['citizen_booking_form'],
      },
    ],
    settings: {
      externalMapsAllowed: false,
      auditRetentionDays: 365,
      bookingRetentionDays: 180,
    },
  });

  const isCap = (v: unknown): v is 'citizen_booking_form' => v === 'citizen_booking_form';

  it('restores a well-formed serialized legal snapshot', () => {
    const serialized = JSON.parse(JSON.stringify(validSnapshot));
    const restored = restoreSnapshotLegal(serialized, isCap);

    expect(restored).not.toBeNull();
    expect(restored?.profileSummary.organizationName).toBe('Stadt Testburg');
    expect(restored?.documentContext.profile.organizationName).toBe('Stadt Testburg');
    expect(restored?.documentContext.obligations.activeCapabilities).toHaveLength(1);
    expect(restored?.documentContext.authorities.dataProtectionAuthority.shortName).toBe('BayLfD');
  });

  it('rejects null, primitives, unknown capabilities, or damaged documentContext', () => {
    expect(restoreSnapshotLegal(null, isCap)).toBeNull();
    expect(restoreSnapshotLegal('bad', isCap)).toBeNull();

    const missingContext = JSON.parse(JSON.stringify(validSnapshot));
    delete missingContext.documentContext;
    expect(restoreSnapshotLegal(missingContext, isCap)).toBeNull();

    const invalidCap = JSON.parse(JSON.stringify(validSnapshot));
    invalidCap.activeCapabilities[0] = 'unknown_capability';
    expect(restoreSnapshotLegal(invalidCap, isCap)).toBeNull();

    const badTransferKind = JSON.parse(JSON.stringify(validSnapshot));
    badTransferKind.documentContext.obligations.activeCapabilities[0].thirdCountryTransferKind =
      'unknown_transfer';
    expect(restoreSnapshotLegal(badTransferKind, isCap)).toBeNull();

    const damagedSession = JSON.parse(JSON.stringify(validSnapshot));
    damagedSession.documentContext.runtime.sessionDuration.unit = 'week';
    expect(restoreSnapshotLegal(damagedSession, isCap)).toBeNull();
  });
});
