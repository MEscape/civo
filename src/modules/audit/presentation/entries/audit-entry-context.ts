import { MS_PER_DAY, invariant } from '@lib/utils';

import { factsOf, headlineOf } from './audit-details';
import { SOURCE_MESSAGE_KEYS, actorLabel } from './audit-labels';

import type { AuditFact } from './audit-details';
import type { AuditEntryView, AuditSubjects } from '../../application/contracts/audit-views';
import type { AppFormatters, AuditTranslator } from '../translation/translator';

/** One entry as the words its row and its details show. */
export interface EntryDescription {
  readonly label: string;
  readonly actor: string;
  readonly area: string;
  readonly facts: readonly AuditFact[];
  /** In the cross-website trail, the website the entry belongs to; otherwise `null`. */
  readonly websiteName: string | null;
  readonly headline: string | null;
  /** Formatted calendar day used to group adjacent entries under one day heading. */
  readonly day: string;
  /** Heading label for the entry's day: "Today", "Yesterday", or the formatted calendar date. */
  readonly dayHeading: string;
  readonly when: string;
}

interface DescribeAuditEntriesInput {
  readonly t: AuditTranslator;
  readonly format: AppFormatters;
  readonly eventLabels: Readonly<Record<string, string>>;
  readonly names: Readonly<Record<string, string>> | null;
  readonly subjects: AuditSubjects;
  readonly websites?: ReadonlyArray<{ readonly id: string; readonly name: string }> | undefined;
  readonly readAt: Date;
}

const HALF_DAY_MS = MS_PER_DAY / 2;
const YESTERDAY_SEARCH_OFFSETS_MS = [HALF_DAY_MS, MS_PER_DAY, MS_PER_DAY + HALF_DAY_MS] as const;

/**
 * Finds the formatted label for the calendar day immediately before `readAt` in `format`'s
 * timezone. Stepping back in 12-hour increments (12h, 24h, 36h) handles both 23-hour spring-forward
 * and 25-hour fall-back DST days without needing the timezone identifier.
 */
function yesterdayLabelOf(readAt: Date, today: string, format: AppFormatters): string {
  const baseMs = readAt.getTime();
  for (const offsetMs of YESTERDAY_SEARCH_OFFSETS_MS) {
    const candidate = format.date(new Date(baseMs - offsetMs));
    if (candidate !== today) {
      return candidate;
    }
  }
  return format.date(new Date(baseMs - MS_PER_DAY));
}

function dayHeadingLabel(
  day: string,
  days: {
    readonly today: string;
    readonly yesterday: string;
    readonly todayHeading: string;
    readonly yesterdayHeading: string;
  },
): string {
  if (day === days.today) {
    return days.todayHeading;
  }
  if (day === days.yesterday) {
    return days.yesterdayHeading;
  }
  return day;
}

/**
 * Precomputes display descriptions for every entry in one pass so day labels, facts, and website
 * names are derived once rather than recomputed per table column or row group boundary.
 */
export function describeAuditEntries(
  entries: readonly AuditEntryView[],
  { t, format, eventLabels, names, subjects, websites, readAt }: DescribeAuditEntriesInput,
): {
  readonly describedOf: (entry: AuditEntryView) => EntryDescription;
  readonly hasWebsites: boolean;
} {
  const websiteNames =
    websites === undefined
      ? undefined
      : new Map(websites.map((website) => [website.id, website.name]));
  const today = format.date(readAt);
  const headingDays = {
    today,
    yesterday: yesterdayLabelOf(readAt, today, format),
    todayHeading: t('details.today'),
    yesterdayHeading: t('details.yesterday'),
  };

  const descriptions = new Map<string, EntryDescription>();
  for (const entry of entries) {
    const facts = factsOf(entry.details, subjects);
    const day = format.date(entry.occurredAt);
    descriptions.set(entry.id, {
      label: eventLabels[entry.type] ?? entry.type,
      actor: actorLabel(t, entry, names),
      area: t(SOURCE_MESSAGE_KEYS[entry.source]),
      facts,
      websiteName:
        websiteNames === undefined ? null : (websiteNames.get(entry.websiteId) ?? entry.websiteId),
      headline: headlineOf(facts),
      day,
      dayHeading: dayHeadingLabel(day, headingDays),
      when: format.date(entry.occurredAt, { timeStyle: 'short' }),
    });
  }

  return {
    describedOf: (entry) => {
      const described = descriptions.get(entry.id);
      invariant(
        described !== undefined,
        `Missing precomputed description for audit entry ${entry.id}`,
      );
      return described;
    },
    hasWebsites: websiteNames !== undefined,
  };
}
