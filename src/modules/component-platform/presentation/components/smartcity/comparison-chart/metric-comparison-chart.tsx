import { Container, Section, SectionHeading } from '@components/layout/layout-primitives';

import { getAppFormatters, getTranslations } from '@i18n/server';

import { groupBy } from '@lib/utils';

import { ChartFigure } from '../../shared/chart-figure';
import { ContentOriginBadge } from '../../shared/content-origin-badge';
import { ContentState } from '../../shared/content-state';
import { TruncationNotice } from '../../shared/truncation-notice';
import { comparisonRows } from '../support/chart-tables';

import { MetricComparisonChartClient } from './metric-comparison-chart.client';

import type {
  ComponentProps,
  RenderContext,
} from '../../../../application/contracts/component-platform-constraints';
import type { LoadContent } from '../../page-renderer/load-content';

interface MetricComparisonChartComponentProps {
  readonly props: ComponentProps<'metricComparisonChart'>;
  readonly context: RenderContext;
  readonly loadContent: LoadContent;
}

/** Current value against target, side by side, grouped by unit so incompatible scales never share an axis. */
export async function MetricComparisonChart({
  props,
  context,
  loadContent,
}: MetricComparisonChartComponentProps) {
  const [t, fmt, result] = await Promise.all([
    getTranslations('componentPlatform'),
    getAppFormatters(),
    loadContent({
      kind: 'SmartCityGoal',
      mode: context.mode,
      websiteId: context.websiteId,
      datasetId: props.datasetId,
      category: props.category,
    }),
  ]);
  const heading = props.heading ?? t('metricComparisonChart.defaultHeading');

  if (result.isErr()) {
    return <ContentState kind="error" heading={heading} />;
  }
  const { items, origin } = result.value;
  if (items.length === 0) {
    return <ContentState kind="empty" heading={heading} />;
  }

  return (
    <Section className="relative">
      <Container>
        <SectionHeading>{heading}</SectionHeading>
        <div className="space-y-8">
          {Array.from(
            groupBy(items, (goal) => goal.unit),
            ([unit, goals]) => {
              const title = unit === undefined ? heading : `${heading} (${unit})`;
              return (
                <div key={unit ?? ''}>
                  {unit !== undefined && (
                    <h3 className="mb-3 font-heading text-lg font-semibold text-copy">{title}</h3>
                  )}
                  <ChartFigure
                    label={t('charts.chartLabel', { title })}
                    showDataLabel={t('charts.showData')}
                    table={{
                      caption: title,
                      columns: [
                        t('charts.columns.label'),
                        t('metricComparisonChart.actual'),
                        t('metricComparisonChart.target'),
                      ],
                      rows: comparisonRows(goals, fmt),
                    }}
                  >
                    <MetricComparisonChartClient
                      data={goals.map((goal) => ({
                        label: goal.label,
                        value: goal.value,
                        target: goal.target,
                      }))}
                      unit={unit}
                      labels={{
                        actual: t('metricComparisonChart.actual'),
                        target: t('metricComparisonChart.target'),
                      }}
                    />
                  </ChartFigure>
                </div>
              );
            },
          )}
        </div>
      </Container>
      {result.value.isTruncated && <TruncationNotice />}
      <ContentOriginBadge origin={origin} />
    </Section>
  );
}
