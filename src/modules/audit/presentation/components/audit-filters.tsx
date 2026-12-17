import { CheckboxField } from '@components/shared/field';
import {
  ANY_FILTER_VALUE,
  FilterBar,
  FilterChips,
  FilterSelect,
} from '@components/shared/filter-bar';

import type { Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildQueryString } from '@lib/utils';

import { AUDIT_PERIODS, AUDIT_SOURCES } from '../../application/contracts/audit-views';
import { buildAuditFilterChoices, tallyAuditSources } from '../entries/audit-filter-options';
import { SOURCE_MESSAGE_KEYS } from '../entries/audit-labels';
import { auditParamsOf } from '../schemas/audit-filter-schema';

import type {
  AuditFilter,
  AuditSource,
  AuditTypeCountView,
} from '../../application/contracts/audit-views';

export interface AuditFiltersProps {
  readonly locale: Locale;
  /** The page address without its query: the filters are links and a GET form back to it. */
  readonly pathname: string;
  readonly filter: AuditFilter;
  /** The page size in use; applying the filters keeps it. */
  readonly pageSize: number;
  /** Matching entries per type in the chosen period, whatever area and event are chosen. */
  readonly types: readonly AuditTypeCountView[];
  readonly eventLabels: Readonly<Record<string, string>>;
  /** The members who appear in the trail, with their names. */
  readonly members: ReadonlyArray<{ readonly id: string; readonly name: string }>;
  /** False when member names could not be resolved (e.g. auth disabled), avoiding false "Former member" labels. */
  readonly namesAvailable?: boolean | undefined;
  /** The platform-wide trail offers a website to narrow it to; a website's own trail does not. */
  readonly websites?: ReadonlyArray<{ readonly id: string; readonly name: string }> | undefined;
}

/**
 * The trail's filters. The areas are links with their counts, so one click
 * narrows the list and the numbers say where to look; the rest is a plain GET
 * form whose event list holds only events that happened in the chosen area
 * and period. The state is the address: a filtered view can be shared.
 */
export async function AuditFilters({
  locale,
  pathname,
  filter,
  pageSize,
  types,
  eventLabels,
  members,
  namesAvailable = true,
  websites,
}: AuditFiltersProps) {
  const t = await getTranslations<'audit'>({ locale, namespace: 'audit' });
  const { total, bySource } = tallyAuditSources(types);
  const countOf = (source: AuditSource | null) =>
    source === null ? total : (bySource.get(source) ?? 0);

  // Choosing an area starts its events afresh while preserving the active page size.
  const areaHref = (source: AuditSource | null) =>
    `${pathname}${buildQueryString({
      ...auditParamsOf({ ...filter, source, type: null }),
      pageSize,
    })}`;
  const areas = [
    null,
    ...AUDIT_SOURCES.filter((source) => countOf(source) > 0 || source === filter.source),
  ];

  const { eventOptions, whoOptions, who, websiteOptions } = buildAuditFilterChoices({
    locale,
    filter,
    types,
    eventLabels,
    members,
    namesAvailable,
    websites,
    t,
  });

  return (
    <div className="divide-y divide-border border-b border-border">
      <div className="px-4 py-3">
        <FilterChips
          label={t('filters.areas')}
          chips={areas.map((source) => ({
            key: source ?? 'all',
            href: areaHref(source),
            isActive: source === filter.source,
            label: t('filters.areaCount', {
              label: source === null ? t('sources.all') : t(SOURCE_MESSAGE_KEYS[source]),
              count: countOf(source),
            }),
          }))}
        />
      </div>

      {/*
        The fields only take their starting value when they mount. Links (an
        area, "everything by ...", reset) change the filter without a reload, so
        the form is keyed by the filter: a new filter is a new form.
      */}
      <FilterBar
        key={JSON.stringify(auditParamsOf(filter))}
        action={pathname}
        label={t('filters.label')}
        applyLabel={t('filters.apply')}
        resetLabel={t('filters.reset')}
        resetHref={pathname}
        className="px-4 py-3"
      >
        {filter.source !== null && <input type="hidden" name="area" value={filter.source} />}
        <input type="hidden" name="pageSize" value={pageSize} />
        {websiteOptions !== undefined && (
          <FilterSelect
            id="audit-website"
            name="website"
            label={t('filters.website')}
            options={websiteOptions}
            defaultValue={filter.websiteId ?? ANY_FILTER_VALUE}
          />
        )}
        <FilterSelect
          id="audit-event"
          name="event"
          label={t('filters.event')}
          options={[{ value: ANY_FILTER_VALUE, label: t('filters.anyEvent') }, ...eventOptions]}
          defaultValue={filter.type ?? ANY_FILTER_VALUE}
          className="min-w-56 flex-1"
        />
        <FilterSelect
          id="audit-who"
          name="who"
          label={t('filters.who')}
          options={whoOptions}
          defaultValue={who ?? ANY_FILTER_VALUE}
        />
        <FilterSelect
          id="audit-period"
          name="period"
          label={t('filters.period')}
          options={AUDIT_PERIODS.map((period) => ({
            value: period,
            label: t(`periods.${period}`),
          }))}
          defaultValue={filter.period}
        />
        <div className="flex h-9 items-center px-1">
          <CheckboxField
            id="audit-warnings"
            name="warnings"
            value="1"
            label={t('filters.onlyWarnings')}
            defaultChecked={filter.onlyWarnings}
          />
        </div>
      </FilterBar>
    </div>
  );
}
