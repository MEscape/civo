import { Container, Section, SectionHeading } from '@components/layout/layout-primitives';
import { Badge } from '@components/ui/badge';
import type { BadgeProps } from '@components/ui/badge';

import { getAppFormatters, getTranslations } from '@i18n/server';

import { hasOwnKey } from '@lib/utils';

import { ContentOriginBadge } from '../../shared/content-origin-badge';
import { ContentState } from '../../shared/content-state';
import { formatContentDate } from '../../shared/format-content-date';

import type {
  ComponentProps,
  RenderContext,
} from '../../../../application/contracts/component-platform-constraints';
import type { ContentListView } from '../../../../application/contracts/content-views';
import type { LoadContent } from '../../page-renderer/load-content';

type CollectionEntry = ContentListView<'WasteCollectionEntry'>['items'][number];

/** One distinct token colour per bin, so neighbouring dates are told apart at a glance; the label carries the meaning too. */
const BADGE_VARIANTS = {
  restmuell: 'secondary',
  biomuell: 'success',
  papier: 'info',
  gelberSack: 'warning',
  sperrmuell: 'accent',
} as const satisfies Record<string, BadgeProps['variant']>;

const DAY_KEY_FORMAT = { year: 'numeric', month: '2-digit', day: '2-digit' } as const;
const LEAD_DATE_FORMAT = { weekday: 'long', day: 'numeric', month: 'long' } as const;
const ROW_DATE_FORMAT = { weekday: 'short', day: '2-digit', month: 'short' } as const;

/** Historical stored keys stay translated; source-defined collection labels remain unchanged. */
function WasteTypeBadge({
  type,
  resolveLabel,
}: {
  readonly type: string;
  readonly resolveLabel: (known: keyof typeof BADGE_VARIANTS) => string;
}) {
  const isKnown = hasOwnKey(BADGE_VARIANTS, type);
  return (
    <Badge variant={isKnown ? BADGE_VARIANTS[type] : 'secondary'} className="whitespace-normal">
      {isKnown ? resolveLabel(type) : type}
    </Badge>
  );
}

interface WasteCalendarComponentProps {
  readonly props: ComponentProps<'wasteCalendar'>;
  readonly context: RenderContext;
  readonly loadContent: LoadContent;
}

/** The earliest calendar day (with every bin collected that day) and the days after it. */
function groupByNext(entries: readonly CollectionEntry[], dayKey: (instant: string) => string) {
  const sorted = [...entries].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const first = sorted[0];
  if (first === undefined) {
    return null;
  }
  const firstDay = dayKey(first.date);
  return {
    date: first.date,
    next: sorted.filter((entry) => dayKey(entry.date) === firstDay),
    later: sorted.filter((entry) => dayKey(entry.date) !== firstDay),
  };
}

/** The next waste collections, colour-coded by waste type; the nearest one leads. */
export async function WasteCalendar({ props, context, loadContent }: WasteCalendarComponentProps) {
  const [t, format, result] = await Promise.all([
    getTranslations('componentPlatform'),
    getAppFormatters(),
    loadContent({
      kind: 'WasteCollectionEntry',
      mode: context.mode,
      websiteId: context.websiteId,
      datasetId: props.datasetId,
      additionalDatasetIds: props.additionalDatasetIds,
      category: props.district,
      limit: props.limit,
    }),
  ]);
  const heading = props.heading ?? t('wasteCalendar.defaultHeading');

  if (result.isErr()) {
    return <ContentState kind="error" heading={heading} />;
  }
  const groups = groupByNext(result.value.items, (instant) =>
    formatContentDate(instant, format, DAY_KEY_FORMAT),
  );
  if (groups === null) {
    return <ContentState kind="empty" heading={heading} />;
  }

  return (
    <Section tone="muted" className="relative">
      <Container>
        <SectionHeading>{heading}</SectionHeading>
        <div className="max-w-[var(--civo-width-narrow)]">
          <div className={groups.later.length > 0 ? 'border-b border-border pb-6' : undefined}>
            <p className="text-sm font-medium text-copy-muted">{t('wasteCalendar.next')}</p>
            <time
              dateTime={groups.date}
              className="mt-1 block font-heading text-2xl text-copy tabular-nums sm:text-3xl"
            >
              {formatContentDate(groups.date, format, LEAD_DATE_FORMAT)}
            </time>
            <ul className="mt-3 flex flex-col gap-2">
              {groups.next.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <WasteTypeBadge
                    type={entry.wasteType}
                    resolveLabel={(known) => t(`wasteCalendar.types.${known}`)}
                  />
                  {entry.district !== undefined && (
                    <span className="text-sm text-copy-muted">{entry.district}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {groups.later.length > 0 && (
            <ul className="flex flex-col divide-y divide-border">
              {groups.later.map((entry) => (
                <li key={entry.id} className="flex items-baseline justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <time
                      dateTime={entry.date}
                      className="text-base font-medium text-copy tabular-nums"
                    >
                      {formatContentDate(entry.date, format, ROW_DATE_FORMAT)}
                    </time>
                    {entry.district !== undefined && (
                      <p className="text-sm text-copy-muted">{entry.district}</p>
                    )}
                  </div>
                  <WasteTypeBadge
                    type={entry.wasteType}
                    resolveLabel={(known) => t(`wasteCalendar.types.${known}`)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </Container>
      <ContentOriginBadge origin={result.value.origin} />
    </Section>
  );
}
