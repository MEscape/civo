import { beforeEach, describe, expect, it, vi } from 'vitest';

import { auditAccessDenied } from '@modules/audit/domain/errors/audit-errors';
import { EMPTY_AUDIT_FILTER } from '@modules/audit/domain/models/audit-filter';
import type { AuditAccess } from '@modules/audit/domain/ports/audit-access.port';

import { serverEnv } from '@lib/config/server';
import { errAsync, okAsync } from '@lib/result';
import { MS_PER_DAY } from '@lib/utils';

import type { TrailStore } from './support/trail-store';

const state = vi.hoisted((): { stores: TrailStore[] } => ({ stores: [] }));
vi.mock('@modules/audit/infrastructure/prisma/prisma-audit-trail.repository', async () => {
  const { TrailStore } = await import('./support/trail-store');
  return {
    PrismaAuditTrailRepository: class extends TrailStore {
      constructor() {
        super();
        state.stores.push(this);
      }
    },
  };
});

const SITE_A = '00000000-0000-4000-8000-00000000000a';
const PLATFORM = { kind: 'platform' } as const;

const allowed: AuditAccess = {
  authorizeWebsite: () => okAsync(undefined),
  listReadableWebsites: () => okAsync({ isPlatform: true, websites: [], isTruncated: false }),
};
const denied: AuditAccess = {
  authorizeWebsite: () => errAsync(auditAccessDenied()),
  listReadableWebsites: () => errAsync(auditAccessDenied()),
};

beforeEach(() => {
  vi.resetModules();
  state.stores.length = 0;
});

describe('audit composition', () => {
  it('constructs no persistence adapter just to import or wrap an event log', async () => {
    const { withAuditTrail } = await import('@modules/audit/composition');
    withAuditTrail(
      { record: () => undefined },
      {
        source: 'auth',
        levels: { changed: 'info' },
        policy: { changed: 'member' },
      },
    );
    expect(state.stores).toEqual([]);
  });

  it('builds isolated query sets from explicit access adapters without shared mutable state', async () => {
    const { createAuditQueries } = await import('@modules/audit/composition');
    const permitted = createAuditQueries(allowed, () =>
      okAsync({ names: [{ id: 'a', name: 'Anna' }], isTruncated: false }),
    );
    const refused = createAuditQueries(denied, () => errAsync(auditAccessDenied()));

    expect((await refused.getAuditTrail.execute(SITE_A, EMPTY_AUDIT_FILTER)).isErr()).toBe(true);
    expect(state.stores[0]?.reads).toEqual([]);
    expect((await refused.resolveMemberNames(['a'], PLATFORM)).isErr()).toBe(true);

    expect((await permitted.getAuditTrail.execute(SITE_A, EMPTY_AUDIT_FILTER)).isOk()).toBe(true);
    expect((await permitted.resolveMemberNames(['a'], PLATFORM))._unsafeUnwrap().names).toEqual([
      { id: 'a', name: 'Anna' },
    ]);
  });

  it('logs first and appends only events retained by the source policy', async () => {
    const { withAuditTrail } = await import('@modules/audit/composition');
    const recorded: string[] = [];
    const log = withAuditTrail(
      {
        record: (event: { type: 'changed' | 'noise'; tenantId: string }) => {
          expect(state.stores[0]?.appended ?? []).toEqual([]);
          recorded.push(event.type);
        },
      },
      {
        source: 'auth',
        levels: { changed: 'info', noise: 'info' },
        policy: { changed: 'member', noise: false },
      },
    );
    log.record({ type: 'noise', tenantId: SITE_A });
    expect(state.stores).toEqual([]);
    log.record({ type: 'changed', tenantId: SITE_A });
    expect(recorded).toEqual(['noise', 'changed']);
    expect(state.stores[0]?.appended).toEqual([
      expect.objectContaining({ type: 'changed', websiteId: SITE_A }),
    ]);
  });

  it('contains unexpected synchronous failures in trail recording without failing the caller', async () => {
    const { systemClock: clock } = await import('@lib/clock');
    vi.spyOn(clock, 'now').mockImplementation(() => {
      throw new Error('clock broken');
    });
    try {
      const { withAuditTrail } = await import('@modules/audit/composition');
      const recorded: string[] = [];
      const log = withAuditTrail(
        {
          record: (event: { type: 'changed'; tenantId: string }) => {
            recorded.push(event.type);
          },
        },
        {
          source: 'auth',
          levels: { changed: 'info' },
          policy: { changed: 'member' },
        },
      );
      expect(() => {
        log.record({ type: 'changed', tenantId: SITE_A });
      }).not.toThrow();
      expect(recorded).toEqual(['changed']);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('starts retention once, prunes immediately and leaves an unreferenced daily schedule', async () => {
    const now = new Date('2026-10-29T12:00:00Z');
    const schedule: { run?: () => void; interval?: number; isReferenced: boolean } = {
      isReferenced: true,
    };
    // Keep scheduling observable without starting a real timer in the test process.
    vi.stubGlobal('setInterval', (run: () => void, interval: number) => {
      schedule.run = run;
      schedule.interval = interval;
      return {
        unref: () => {
          schedule.isReferenced = false;
        },
      };
    });
    try {
      const { systemClock: clock } = await import('@lib/clock');
      vi.spyOn(clock, 'now').mockReturnValue(now);
      const { startAuditRetention } = await import('@modules/audit/composition');
      startAuditRetention();
      startAuditRetention();
      const cutoff = new Date(now.getTime() - serverEnv.AUDIT_RETENTION_DAYS * MS_PER_DAY);
      expect(state.stores[0]?.cutoffs).toEqual([cutoff]);
      expect(schedule.interval).toBe(MS_PER_DAY);
      expect(schedule.isReferenced).toBe(false);
      schedule.run?.();
      expect(state.stores[0]?.cutoffs).toEqual([cutoff, cutoff]);
    } finally {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });
});
