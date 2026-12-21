import { describe, expect, it } from 'vitest';

import { EMPTY_AUDIT_FILTER } from '@modules/audit/application/contracts/audit-views';
import type { AuditEntryView } from '@modules/audit/application/contracts/audit-views';
import { dayHeadingOf } from '@modules/audit/presentation/entries/audit-entry-context';
import type { EntryContext } from '@modules/audit/presentation/entries/audit-entry-context';

function berlinContext(readAt: Date): EntryContext {
  const dateFormatter = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return {
    t: ((key: string) => key) as unknown as EntryContext['t'],
    format: {
      date: (value: Date | string) => dateFormatter.format(new Date(value)),
      dateTime: (value: Date | string) => dateFormatter.format(new Date(value)),
      number: (value: number) => String(value),
      bytes: (value: number) => `${String(value)} B`,
    } as unknown as EntryContext['format'],
    pathname: '/audit',
    filter: EMPTY_AUDIT_FILTER,
    eventLabels: {},
    names: null,
    subjects: {},
    readAt,
  };
}

function entryAt(occurredAt: Date): AuditEntryView {
  return {
    id: 'entry-1',
    websiteId: '00000000-0000-4000-8000-000000000001',
    source: 'website',
    type: 'website.updated',
    severity: 'info',
    actorKind: 'system',
    actorId: null,
    details: {},
    occurredAt,
  };
}

describe('dayHeadingOf across DST transitions', () => {
  it('labels today, yesterday, and older dates accurately on normal days', () => {
    const ctx = berlinContext(new Date('2026-06-15T12:00:00+02:00'));

    expect(dayHeadingOf(entryAt(new Date('2026-06-15T08:00:00+02:00')), ctx)).toBe('details.today');
    expect(dayHeadingOf(entryAt(new Date('2026-06-14T22:00:00+02:00')), ctx)).toBe(
      'details.yesterday',
    );
    expect(dayHeadingOf(entryAt(new Date('2026-06-13T12:00:00+02:00')), ctx)).toBe('13.06.2026');
  });

  it('keeps Yesterday accurate during the first hour after a 23-hour spring-forward DST day', () => {
    // Europe/Berlin sprang forward on 2026-03-29 (23h day). Subtracting 24h from 2026-03-30 00:15 CEST
    // lands on 2026-03-28 23:15 CET instead of 2026-03-29.
    const ctx = berlinContext(new Date('2026-03-30T00:15:00+02:00'));

    expect(dayHeadingOf(entryAt(new Date('2026-03-29T18:00:00+02:00')), ctx)).toBe(
      'details.yesterday',
    );
    expect(dayHeadingOf(entryAt(new Date('2026-03-28T23:15:00+01:00')), ctx)).toBe('28.03.2026');
  });

  it('keeps Yesterday accurate during the final hour of a 25-hour fall-back DST day', () => {
    // Europe/Berlin fell back on 2026-10-25 (25h day). Subtracting 24h from 2026-10-25 23:45 CET
    // lands on 2026-10-25 00:45 CEST (still today).
    const ctx = berlinContext(new Date('2026-10-25T23:45:00+01:00'));

    expect(dayHeadingOf(entryAt(new Date('2026-10-24T18:00:00+02:00')), ctx)).toBe(
      'details.yesterday',
    );
    expect(dayHeadingOf(entryAt(new Date('2026-10-25T00:45:00+02:00')), ctx)).toBe('details.today');
  });
});
