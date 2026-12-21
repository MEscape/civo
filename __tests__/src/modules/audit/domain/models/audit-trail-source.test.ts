import { describe, expect, it } from 'vitest';

import { toAuditEntry } from '@modules/audit/domain/models/audit-trail-source';
import type { AuditTrailSource } from '@modules/audit/domain/models/audit-trail-source';

type EventName = 'thing.changed' | 'thing.booked' | 'thing.swept' | 'thing.refused';

const SOURCE: AuditTrailSource<EventName> = {
  source: 'booking',
  levels: {
    'thing.changed': 'info',
    'thing.booked': 'info',
    'thing.swept': 'info',
    'thing.refused': 'warn',
  },
  policy: {
    'thing.changed': 'member',
    'thing.booked': 'visitor',
    'thing.swept': false,
    'thing.refused': 'member',
  },
};

const AT = new Date('2026-10-16T08:00:00Z');
const SITE_1 = '00000000-0000-4000-8000-000000000001';

/** A module event as the port receives it: a type and whatever the module put next to it. */
function event(fields: { readonly type: EventName } & Readonly<Record<string, unknown>>): {
  readonly type: EventName;
} {
  return fields;
}

describe('a module event in the trail', () => {
  it('is placed in its website, names its member and keeps only the describing fields', () => {
    const entry = toAuditEntry(
      event({
        type: 'thing.changed',
        tenantId: SITE_1,
        websiteId: SITE_1,
        actorId: 'actor-1',
        thingId: 'thing-9',
        count: 3,
        fields: ['name', 'slug'],
        nested: { secret: 'never' },
      }),
      SOURCE,
      AT,
    );

    expect(entry).toEqual({
      websiteId: SITE_1,
      source: 'booking',
      type: 'thing.changed',
      severity: 'info',
      actor: { kind: 'member', id: 'actor-1' },
      details: { thingId: 'thing-9', count: 3, fields: ['name', 'slug'] },
      occurredAt: AT,
    });
  });

  it('is a visitor’s when the event names nobody and the policy says so', () => {
    const entry = toAuditEntry(event({ type: 'thing.booked', tenantId: SITE_1 }), SOURCE, AT);

    expect(entry?.actor).toEqual({ kind: 'visitor' });
    expect(entry?.websiteId).toBe(SITE_1);
  });

  it('carries the module’s warning level', () => {
    const entry = toAuditEntry(
      event({ type: 'thing.refused', tenantId: SITE_1, actorId: 'actor-1' }),
      SOURCE,
      AT,
    );

    expect(entry?.severity).toBe('warn');
  });

  it('is a warning when the event names an error, whatever the level of its type', () => {
    const failed = toAuditEntry(
      event({ type: 'thing.changed', tenantId: SITE_1, actorId: 'actor-1', errorCode: 'x.down' }),
      SOURCE,
      AT,
    );
    const passed = toAuditEntry(
      event({ type: 'thing.changed', tenantId: SITE_1, actorId: 'actor-1', errorCode: null }),
      SOURCE,
      AT,
    );
    const blank = toAuditEntry(
      event({ type: 'thing.changed', tenantId: SITE_1, actorId: 'actor-1', errorCode: '   ' }),
      SOURCE,
      AT,
    );

    expect(failed?.severity).toBe('warn');
    expect(passed?.severity).toBe('info');
    expect(blank?.severity).toBe('info');
  });

  it('is not kept when the policy leaves it in the logs', () => {
    expect(toAuditEntry(event({ type: 'thing.swept', tenantId: SITE_1 }), SOURCE, AT)).toBeNull();
  });

  it('normalizes uppercase website UUIDs to lowercase', () => {
    const entry = toAuditEntry(
      event({ type: 'thing.changed', tenantId: SITE_1.toUpperCase(), actorId: 'actor-1' }),
      SOURCE,
      AT,
    );
    expect(entry?.websiteId).toBe(SITE_1);
  });

  it('is not kept when it belongs to no website', () => {
    expect(
      toAuditEntry(event({ type: 'thing.changed', actorId: 'actor-1' }), SOURCE, AT),
    ).toBeNull();
    expect(
      toAuditEntry(
        event({ type: 'thing.refused', tenantId: 'platform', actorId: 'actor-1' }),
        SOURCE,
        AT,
      ),
    ).toBeNull();
  });

  it('snapshots string array details so caller mutations do not alter the entry', () => {
    const fields = ['name'];
    const entry = toAuditEntry(
      event({ type: 'thing.changed', tenantId: SITE_1, actorId: 'actor-1', fields }),
      SOURCE,
      AT,
    );
    fields.push('slug');

    expect(entry?.details['fields']).toEqual(['name']);
  });

  it('ignores inherited prototype keys as event types', () => {
    expect(
      toAuditEntry(
        { type: 'toString' as EventName, tenantId: SITE_1 } as { readonly type: EventName },
        SOURCE,
        AT,
      ),
    ).toBeNull();
  });
});
