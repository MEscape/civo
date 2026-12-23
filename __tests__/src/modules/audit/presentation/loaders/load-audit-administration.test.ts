import { describe, expect, it, vi } from 'vitest';

import type { AuditReaders } from '@modules/audit/application/contracts/audit-views';
import { loadAuditAdministration } from '@modules/audit/presentation/loaders/load-audit-administration';
import { loadAuditEventLabels } from '@modules/audit/presentation/loaders/load-audit-event-labels';

import { forbiddenError, infrastructureError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';

import { entryView, trailView } from '../support/trail-view';

vi.mock('@modules/audit/presentation/loaders/load-audit-event-labels', () => ({
  loadAuditEventLabels: vi.fn(async () => ({})),
}));

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  notFound: () => {
    throw new Error('not-found');
  },
}));
const scope = { kind: 'website', websiteId: 'site-1' } as const;

function readers(): AuditReaders {
  return {
    getAuditTrail: { execute: () => okAsync(trailView) },
    getAuditTrailAcrossWebsites: {
      execute: () =>
        okAsync({
          ...trailView,
          reach: 'websites',
          websites: [{ id: 'site-1', name: 'Town' }],
          isWebsitesTruncated: true,
        }),
    },
    resolveMemberNames: () => okAsync({ names: [], isTruncated: false }),
  };
}
const input = {
  locale: 'en',
  pathname: '/websites/site-1/audit',
  scope,
  searchParams: {},
} as const;

describe('loadAuditAdministration', () => {
  it('loads translated labels for entries and event facets in the selected locale', async () => {
    const queries = readers();
    vi.mocked(loadAuditEventLabels).mockResolvedValueOnce({ 'website.created': 'Website created' });
    const view = await loadAuditAdministration({ ...input, queries });
    expect(loadAuditEventLabels).toHaveBeenLastCalledWith('en', [
      ...trailView.entries.items,
      ...trailView.types,
    ]);
    expect(view.eventLabels).toEqual({ 'website.created': 'Website created' });
  });

  it('also loads the translated label for an active event filter even when no entries match', async () => {
    const queries = readers();
    vi.mocked(loadAuditEventLabels).mockResolvedValueOnce({ 'page.deleted': 'Page deleted' });
    const view = await loadAuditAdministration({
      ...input,
      searchParams: { event: 'page.deleted' },
      queries,
    });
    expect(loadAuditEventLabels).toHaveBeenLastCalledWith(
      'en',
      expect.arrayContaining([{ type: 'page.deleted' }]),
    );
    expect(view.eventLabels['page.deleted']).toBe('Page deleted');
  });
  it('loads the selected website, parses pagination, and deduplicates permitted actor lookups', async () => {
    const queries: AuditReaders = {
      ...readers(),
      resolveMemberNames: (ids) => {
        expect(ids).toEqual(['actor-1']);
        return okAsync({ names: [{ id: 'actor-1', name: 'Ada' }], isTruncated: false });
      },
    };
    let received: unknown;
    queries.getAuditTrail.execute = (websiteId, filter, page) => {
      received = { websiteId, filter, page };
      return okAsync(trailView);
    };
    const view = await loadAuditAdministration({ ...input, searchParams: { page: '2' }, queries });
    expect(received).toMatchObject({ websiteId: 'site-1', page: { page: '2' } });
    expect(view.names).toEqual({ 'actor-1': 'Ada' });
    expect(view.websites).toBeUndefined();
  });

  it('names the members an entry concerns, not only the people who acted', async () => {
    const entry = { ...entryView, details: { subjectId: 'member-9' } };
    let asked: readonly string[] = [];
    const queries: AuditReaders = {
      ...readers(),
      getAuditTrail: {
        execute: () => okAsync({ ...trailView, entries: { ...trailView.entries, items: [entry] } }),
      },
      resolveMemberNames: (ids) => {
        asked = ids;
        return okAsync({ names: [{ id: 'member-9', name: 'Grace' }], isTruncated: false });
      },
    };

    const view = await loadAuditAdministration({ ...input, queries });

    expect(asked).toEqual(['actor-1', 'member-9']);
    expect(view.names).toEqual({ 'member-9': 'Grace' });
  });

  it("hands the ids the entries name to the route's resolver and shows what it returns", async () => {
    const entry = { ...entryView, details: { pageId: 'page-1', datasetId: 'set-1' } };
    const subjects = { page: { 'page-1': { state: 'gone' } } } as const;
    let asked: unknown;
    const view = await loadAuditAdministration({
      ...input,
      queries: {
        ...readers(),
        getAuditTrail: {
          execute: () =>
            okAsync({ ...trailView, entries: { ...trailView.entries, items: [entry] } }),
        },
      },
      resolveSubjects: async (ids) => {
        asked = Object.fromEntries(ids);
        return subjects;
      },
    });

    expect(asked).toEqual({ page: ['page-1'], dataset: ['set-1'] });
    expect(view.subjects).toBe(subjects);
  });

  it('preserves global reach and truncation metadata together with the website destination', async () => {
    const href = (id: string) => `/websites/${id}/audit`;
    const view = await loadAuditAdministration({
      ...input,
      scope: { kind: 'global', websiteAuditHref: href },
      queries: readers(),
    });
    expect(view.websites).toEqual([{ id: 'site-1', name: 'Town' }]);
    expect(view.websiteAuditHref?.('site-1')).toBe('/websites/site-1/audit');
    expect(view.trail).toMatchObject({ isWebsitesTruncated: true, reach: 'websites' });
  });

  it('still renders authorized entries when optional name enrichment is unavailable', async () => {
    const queries: AuditReaders = {
      ...readers(),
      resolveMemberNames: () => errAsync(infrastructureError('names.unavailable', 'Unavailable')),
    };
    expect((await loadAuditAdministration({ ...input, queries })).names).toBeNull();
  });

  it('does not look up names when only anonymous entries are shown', async () => {
    const queries: AuditReaders = {
      ...readers(),
      resolveMemberNames: () => {
        throw new Error('Unexpected identity lookup');
      },
    };
    queries.getAuditTrail.execute = () =>
      okAsync({
        ...trailView,
        memberIds: [],
        entries: {
          ...trailView.entries,
          items: [{ ...entryView, actor: { kind: 'visitor' } }],
        },
      });
    expect((await loadAuditAdministration({ ...input, queries })).names).toBeNull();
  });

  it('includes an active member filter id in name resolution even when no entries match', async () => {
    let asked: readonly string[] = [];
    const queries: AuditReaders = {
      ...readers(),
      getAuditTrail: {
        execute: () =>
          okAsync({
            ...trailView,
            memberIds: [],
            entries: { ...trailView.entries, items: [], total: 0 },
          }),
      },
      resolveMemberNames: (ids) => {
        asked = ids;
        return okAsync({ names: [{ id: 'active-9', name: 'Grace' }], isTruncated: false });
      },
    };
    const view = await loadAuditAdministration({
      ...input,
      searchParams: { who: 'member:active-9' },
      queries,
    });
    expect(asked).toEqual(['active-9']);
    expect(view.names).toEqual({ 'active-9': 'Grace' });
  });

  it('hides denied resources and propagates infrastructure errors rather than returning empty trails', async () => {
    const queries = readers();
    queries.getAuditTrail.execute = () => errAsync(forbiddenError('audit.access_denied', 'Denied'));
    await expect(loadAuditAdministration({ ...input, queries })).rejects.toThrow('not-found');
    const failure = infrastructureError('audit.persistence_failed', 'Unavailable');
    queries.getAuditTrail.execute = () => errAsync(failure);
    await expect(loadAuditAdministration({ ...input, queries })).rejects.toMatchObject({
      cause: failure,
    });
  });

  it('strips stray website query params in website scope and normalizes uppercase website UUIDs', async () => {
    const upper = '00000000-0000-4000-8000-0000000000AB';
    const lower = upper.toLowerCase();
    let queriedWebsiteId: string | undefined;
    let memberScope: unknown;
    const queries: AuditReaders = {
      ...readers(),
      getAuditTrail: {
        execute: (websiteId) => {
          queriedWebsiteId = websiteId;
          return okAsync(trailView);
        },
      },
      resolveMemberNames: (_ids, receivedScope) => {
        memberScope = receivedScope;
        return okAsync({ names: [{ id: 'actor-1', name: 'Ada' }], isTruncated: true });
      },
    };

    const view = await loadAuditAdministration({
      ...input,
      scope: { kind: 'website', websiteId: upper },
      searchParams: { website: '00000000-0000-4000-8000-000000000099' },
      queries,
    });

    expect(view.filter.websiteId).toBeNull();
    expect(queriedWebsiteId).toBe(lower);
    expect(memberScope).toEqual({ kind: 'website', websiteId: lower });
    expect(view.trail.isMembersTruncated).toBe(true);
  });
});
