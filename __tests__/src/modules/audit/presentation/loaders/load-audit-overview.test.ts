import { describe, expect, it, vi } from 'vitest';

import type { AuditDigestReader } from '@modules/audit/application/contracts/audit-views';
import { loadAuditOverview } from '@modules/audit/presentation/loaders/load-audit-overview';

import {
  forbiddenError,
  infrastructureError,
  unauthorizedError,
  validationError,
} from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';

import { entryView } from '../support/trail-view';

vi.mock('@i18n/server', () => ({ getMessages: () => Promise.resolve({}) }));

const noNames = () => okAsync({ names: [], isTruncated: false });
const WEBSITE_ID = '00000000-0000-4000-8000-000000000001';

const digestView = {
  days: [{ day: '2026-10-15', total: 2, warnings: 1 }],
  total: 2,
  warnings: 1,
  recent: [entryView],
  period: '30d' as const,
};

describe('loadAuditOverview', () => {
  it('loads digest, deduplicated member names, and event labels', async () => {
    const resolveMemberNames = vi.fn(() =>
      okAsync({ names: [{ id: 'actor-1', name: 'Ada' }], isTruncated: false }),
    );
    const queries: AuditDigestReader = {
      getAuditDigest: { execute: () => okAsync(digestView) },
      resolveMemberNames,
    };

    const result = await loadAuditOverview({ websiteId: WEBSITE_ID, locale: 'en', queries });

    expect(resolveMemberNames).toHaveBeenCalledWith(['actor-1'], {
      kind: 'website',
      websiteId: WEBSITE_ID,
    });
    expect(result).toEqual({
      digest: digestView,
      eventLabels: {},
      names: { 'actor-1': 'Ada' },
    });
  });

  it('returns null on expected authorization or validation refusals', async () => {
    for (const refusal of [
      unauthorizedError('auth.unauthenticated', 'Unauthenticated'),
      forbiddenError('audit.access_denied', 'Denied'),
      validationError('audit.validation_failed', 'Invalid', { websiteId: ['invalid'] }),
    ]) {
      const queries: AuditDigestReader = {
        getAuditDigest: { execute: () => errAsync(refusal) },
        resolveMemberNames: noNames,
      };
      expect(await loadAuditOverview({ websiteId: WEBSITE_ID, locale: 'en', queries })).toBeNull();
    }
  });

  it('escalates infrastructure failures rather than hiding them as null', async () => {
    const failure = infrastructureError('audit.persistence_failed', 'Database down');
    const queries: AuditDigestReader = {
      getAuditDigest: { execute: () => errAsync(failure) },
      resolveMemberNames: noNames,
    };

    await expect(
      loadAuditOverview({ websiteId: WEBSITE_ID, locale: 'en', queries }),
    ).rejects.toMatchObject({ cause: failure });
  });

  it('degrades to null names when member name resolution fails', async () => {
    const queries: AuditDigestReader = {
      getAuditDigest: { execute: () => okAsync(digestView) },
      resolveMemberNames: () => errAsync(infrastructureError('names.down', 'Unavailable')),
    };

    const result = await loadAuditOverview({ websiteId: WEBSITE_ID, locale: 'en', queries });
    expect(result?.names).toBeNull();
  });

  it('normalizes uppercase website UUIDs before querying digest and resolving member names', async () => {
    const upper = WEBSITE_ID.toUpperCase();
    const getAuditDigest = vi.fn(() => okAsync(digestView));
    const resolveMemberNames = vi.fn(() =>
      okAsync({ names: [{ id: 'actor-1', name: 'Ada' }], isTruncated: false }),
    );
    const queries: AuditDigestReader = {
      getAuditDigest: { execute: getAuditDigest },
      resolveMemberNames,
    };

    await loadAuditOverview({ websiteId: upper, locale: 'en', queries });

    expect(getAuditDigest).toHaveBeenCalledWith(WEBSITE_ID);
    expect(resolveMemberNames).toHaveBeenCalledWith(['actor-1'], {
      kind: 'website',
      websiteId: WEBSITE_ID,
    });
  });
});
