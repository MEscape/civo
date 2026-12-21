import { ANY_FILTER_VALUE } from '@components/shared/filter-bar';

import type { Locale } from '@i18n';

import { whoValueOf } from '../schemas/audit-filter-schema';

import { SOURCE_MESSAGE_KEYS } from './audit-labels';

import type {
  AuditFilter,
  AuditSource,
  AuditTypeCountView,
} from '../../application/contracts/audit-views';
import type { AuditTranslator } from '../translation/translator';

/** Single-pass source totals so chip filtering and labels never repeatedly scan `types`. */
export function tallyAuditSources(types: readonly AuditTypeCountView[]): {
  readonly total: number;
  readonly bySource: ReadonlyMap<AuditSource, number>;
} {
  const bySource = new Map<AuditSource, number>();
  let total = 0;
  for (const entry of types) {
    total += entry.count;
    bySource.set(entry.source, (bySource.get(entry.source) ?? 0) + entry.count);
  }
  return { total, bySource };
}

/** Keep applied choices available even when their event, member, or website is absent from options. */
export function buildAuditFilterChoices({
  locale,
  filter,
  types,
  eventLabels,
  members,
  namesAvailable = true,
  websites,
  t,
}: {
  readonly locale: Locale;
  readonly filter: AuditFilter;
  readonly types: readonly AuditTypeCountView[];
  readonly eventLabels: Readonly<Record<string, string>>;
  readonly members: ReadonlyArray<{ readonly id: string; readonly name: string }>;
  readonly namesAvailable?: boolean | undefined;
  readonly websites?: ReadonlyArray<{ readonly id: string; readonly name: string }> | undefined;
  readonly t: AuditTranslator;
}) {
  const labelOf = (type: string) => eventLabels[type] ?? type;
  const eventOptions = types
    .filter((entry) => filter.source === null || entry.source === filter.source)
    .map((entry) => ({
      value: entry.type,
      label:
        filter.source === null
          ? t('filters.eventInArea', {
              area: t(SOURCE_MESSAGE_KEYS[entry.source]),
              label: labelOf(entry.type),
              count: entry.count,
            })
          : t('filters.eventOption', { label: labelOf(entry.type), count: entry.count }),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
  if (filter.type !== null && !eventOptions.some((option) => option.value === filter.type)) {
    eventOptions.unshift({ value: filter.type, label: labelOf(filter.type) });
  }

  const whoOptions = [
    { value: ANY_FILTER_VALUE, label: t('filters.anyone') },
    { value: 'visitor', label: t('filters.visitors') },
    { value: 'system', label: t('filters.system') },
    ...members.map((member) => ({
      value: whoValueOf({ kind: 'member', id: member.id }),
      label: member.name,
    })),
  ];
  const who = whoValueOf(filter.actor);
  if (who !== undefined && !whoOptions.some((option) => option.value === who)) {
    whoOptions.push({
      value: who,
      label: namesAvailable ? t('actors.formerMember') : t('actors.member'),
    });
  }

  const websiteOptions =
    websites === undefined
      ? undefined
      : [
          { value: ANY_FILTER_VALUE, label: t('filters.anyWebsite') },
          ...websites.map((website) => ({ value: website.id, label: website.name })),
          ...(filter.websiteId !== null &&
          !websites.some((website) => website.id === filter.websiteId)
            ? [{ value: filter.websiteId, label: filter.websiteId }]
            : []),
        ];

  return { eventOptions, whoOptions, who, websiteOptions };
}
