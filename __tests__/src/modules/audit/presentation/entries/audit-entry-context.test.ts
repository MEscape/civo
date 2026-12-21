import { describe, expect, it } from 'vitest';

import type { AuditEntryView } from '@modules/audit/application/contracts/audit-views';
import { describeAuditEntries } from '@modules/audit/presentation/entries/audit-entry-context';
import type {
  AppFormatters,
  AuditTranslator,
} from '@modules/audit/presentation/translation/translator';

function berlinOptions(readAt: Date) {
  const dateFormatter = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFormatter = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
  });
  const format = {
    date: (value: Date | string, options?: { timeStyle?: string }) =>
      options?.timeStyle === undefined
        ? dateFormatter.format(new Date(value))
        : timeFormatter.format(new Date(value)),
    dateTime: (value: Date | string) => dateFormatter.format(new Date(value)),
    number: (value: number) => String(value),
    bytes: (value: number) => `${String(value)} B`,
  } as unknown as AppFormatters;
  const t = ((key: string) => key) as unknown as AuditTranslator;
  return { readAt, format, t };
}

function entryAt(id: string, occurredAt: Date): AuditEntryView {
  return {
    id,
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

function headingFor(occurredAt: Date, readAt: Date): string {
  const entry = entryAt('entry-1', occurredAt);
  const { describedOf } = describeAuditEntries([entry], {
    ...berlinOptions(readAt),
    eventLabels: {},
    names: null,
    subjects: {},
  });
  return describedOf(entry).dayHeading;
}

describe('describeAuditEntries day headings across DST transitions', () => {
  it('labels today, yesterday, and older dates accurately on normal days', () => {
    const readAt = new Date('2026-06-15T12:00:00+02:00');

    expect(headingFor(new Date('2026-06-15T08:00:00+02:00'), readAt)).toBe('details.today');
    expect(headingFor(new Date('2026-06-14T22:00:00+02:00'), readAt)).toBe('details.yesterday');
    expect(headingFor(new Date('2026-06-13T12:00:00+02:00'), readAt)).toBe('13.06.2026');
  });

  it('keeps Yesterday accurate during the first hour after a 23-hour spring-forward DST day', () => {
    // Europe/Berlin sprang forward on 2026-03-29 (23h day). Subtracting 24h from 2026-03-30 00:15 CEST
    // lands on 2026-03-28 23:15 CET instead of 2026-03-29.
    const readAt = new Date('2026-03-30T00:15:00+02:00');

    expect(headingFor(new Date('2026-03-29T18:00:00+02:00'), readAt)).toBe('details.yesterday');
    expect(headingFor(new Date('2026-03-28T23:15:00+01:00'), readAt)).toBe('28.03.2026');
  });

  it('keeps Yesterday accurate during the final hour of a 25-hour fall-back DST day', () => {
    // Europe/Berlin fell back on 2026-10-25 (25h day). Subtracting 24h from 2026-10-25 23:45 CET
    // lands on 2026-10-25 00:45 CEST (still today).
    const readAt = new Date('2026-10-25T23:45:00+01:00');

    expect(headingFor(new Date('2026-10-24T18:00:00+02:00'), readAt)).toBe('details.yesterday');
    expect(headingFor(new Date('2026-10-25T00:45:00+02:00'), readAt)).toBe('details.today');
  });

  it('precomputes day, dayHeading, and website names once for every entry', () => {
    const options = berlinOptions(new Date('2026-06-15T12:00:00+02:00'));
    const todayEntry = entryAt('e-today', new Date('2026-06-15T08:30:00+02:00'));
    const yesterdayEntry = entryAt('e-yesterday', new Date('2026-06-14T22:15:00+02:00'));

    const { describedOf, hasWebsites } = describeAuditEntries([todayEntry, yesterdayEntry], {
      ...options,
      eventLabels: { 'website.updated': 'Website updated' },
      names: null,
      subjects: {},
      websites: [{ id: '00000000-0000-4000-8000-000000000001', name: 'Town' }],
    });

    expect(hasWebsites).toBe(true);
    expect(describedOf(todayEntry)).toMatchObject({
      label: 'Website updated',
      websiteName: 'Town',
      day: '15.06.2026',
      dayHeading: 'details.today',
      when: '08:30',
    });
    expect(describedOf(yesterdayEntry)).toMatchObject({
      day: '14.06.2026',
      dayHeading: 'details.yesterday',
      when: '22:15',
    });
  });
});
