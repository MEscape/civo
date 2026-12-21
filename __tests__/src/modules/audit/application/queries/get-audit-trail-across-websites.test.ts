import { describe, expect, it, vi } from 'vitest';

import { GetAuditTrail } from '@modules/audit/application/queries/get-audit-trail';
import { GetAuditTrailAcrossWebsites } from '@modules/audit/application/queries/get-audit-trail-across-websites';
import { EMPTY_AUDIT_FILTER } from '@modules/audit/domain/models/audit-filter';

import { clock, store } from '../support/audit-world';

const SITE_1 = '00000000-0000-4000-8000-000000000001';
const SITE_2 = '00000000-0000-4000-8000-000000000002';
const SITE_FORBIDDEN = '00000000-0000-4000-8000-000000000099';

describe('which websites a trail covers', () => {
  it('reads one website, the one named', async () => {
    const { entries, access, scopes } = store();

    await new GetAuditTrail({ entries, access, clock }).execute(SITE_1, EMPTY_AUDIT_FILTER);

    expect(scopes).toEqual([{ kind: 'website', websiteId: SITE_1 }]);
  });

  it.each(['', 'x'.repeat(129)])(
    'never falls back to every website for the id %j: it is refused, and nothing is read',
    async (rawId) => {
      const { entries, access, scopes } = store();

      const trail = await new GetAuditTrail({ entries, access, clock }).execute(
        rawId,
        EMPTY_AUDIT_FILTER,
      );

      expect(trail._unsafeUnwrapErr().kind).toBe('validation');
      expect(scopes).toEqual([]);
    },
  );

  it('reads platform-wide when user is platform admin and no website is filtered', async () => {
    const { entries, access, scopes } = store({
      accessibleWebsites: {
        isPlatform: true,
        websites: [
          { id: SITE_1, name: 'Alpha' },
          { id: SITE_2, name: 'Beta' },
        ],
        isTruncated: false,
      },
    });

    const trail = await new GetAuditTrailAcrossWebsites({ entries, access, clock }).execute(
      EMPTY_AUDIT_FILTER,
    );

    expect(trail.isOk()).toBe(true);
    expect(scopes).toEqual([{ kind: 'platform' }]);
    expect(trail._unsafeUnwrap().reach).toBe('platform');
    expect(trail._unsafeUnwrap().websites).toHaveLength(2);
  });

  it('scopes to named allowlist when user manages multiple websites', async () => {
    const { entries, access, scopes } = store({
      accessibleWebsites: {
        isPlatform: false,
        websites: [
          { id: SITE_1, name: 'Alpha' },
          { id: SITE_2, name: 'Beta' },
        ],
        isTruncated: false,
      },
    });

    const trail = await new GetAuditTrailAcrossWebsites({ entries, access, clock }).execute(
      EMPTY_AUDIT_FILTER,
    );

    expect(trail.isOk()).toBe(true);
    expect(scopes).toEqual([{ kind: 'websites', websiteIds: [SITE_1, SITE_2] }]);
    expect(trail._unsafeUnwrap().reach).toBe('websites');
  });

  it('narrows the read to one authorized website when specified in filter', async () => {
    const { entries, access, scopes } = store({
      accessibleWebsites: {
        isPlatform: false,
        websites: [
          { id: SITE_1, name: 'Alpha' },
          { id: SITE_2, name: 'Beta' },
        ],
        isTruncated: false,
      },
    });

    const trail = await new GetAuditTrailAcrossWebsites({ entries, access, clock }).execute({
      ...EMPTY_AUDIT_FILTER,
      websiteId: SITE_2,
    });

    expect(trail.isOk()).toBe(true);
    expect(scopes).toEqual([{ kind: 'website', websiteId: SITE_2 }]);
  });

  it('denies access when user tries to filter for an unauthorized website', async () => {
    const { entries, access, scopes } = store({
      accessibleWebsites: {
        isPlatform: false,
        websites: [{ id: SITE_1, name: 'Alpha' }],
        isTruncated: false,
      },
    });

    const trail = await new GetAuditTrailAcrossWebsites({ entries, access, clock }).execute({
      ...EMPTY_AUDIT_FILTER,
      websiteId: SITE_FORBIDDEN,
    });

    expect(trail.isErr()).toBe(true);
    expect(trail._unsafeUnwrapErr().kind).toBe('forbidden');
    expect(scopes).toHaveLength(0);
  });

  it('denies access across websites when user has no readable websites', async () => {
    const { entries, access, scopes } = store({
      accessibleWebsites: {
        isPlatform: false,
        websites: [],
        isTruncated: false,
      },
    });

    const trail = await new GetAuditTrailAcrossWebsites({ entries, access, clock }).execute(
      EMPTY_AUDIT_FILTER,
    );

    expect(trail.isErr()).toBe(true);
    expect(trail._unsafeUnwrapErr().kind).toBe('forbidden');
    expect(scopes).toHaveLength(0);
  });

  it('reports isWebsitesTruncated when accessible websites list is truncated', async () => {
    const { entries, access } = store({
      accessibleWebsites: {
        isPlatform: true,
        websites: [{ id: SITE_1, name: 'Alpha' }],
        isTruncated: true,
      },
    });

    const trail = await new GetAuditTrailAcrossWebsites({ entries, access, clock }).execute(
      EMPTY_AUDIT_FILTER,
    );

    expect(trail.isOk()).toBe(true);
    expect(trail._unsafeUnwrap().isWebsitesTruncated).toBe(true);
  });

  it('refuses a malformed website in the filter instead of widening to all of them', async () => {
    const { entries, access, scopes } = store();
    const listReadable = vi.spyOn(access, 'listReadableWebsites');

    const trail = await new GetAuditTrailAcrossWebsites({ entries, access, clock }).execute({
      ...EMPTY_AUDIT_FILTER,
      websiteId: '',
    });

    expect(trail._unsafeUnwrapErr().kind).toBe('validation');
    expect(scopes).toEqual([]);
    expect(listReadable).not.toHaveBeenCalled();
  });
});
