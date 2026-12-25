'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import {
  AXIS_FONT_SIZE,
  BAR_RADIUS,
  CHART_COLORS,
  CHART_SERIES_COLORS,
  TOOLTIP_STYLE,
} from '@components/ui/chart-theme';

import { useAppFormatters } from '@i18n/client';

import { withUnit } from '../support/chart-tables';

interface ComparisonDatum {
  readonly label: string;
  readonly value: number;
  readonly target: number;
}

interface ComparisonChartLabels {
  readonly actual: string;
  readonly target: string;
}

interface MetricComparisonChartClientProps {
  readonly data: readonly ComparisonDatum[];
  readonly unit?: string | undefined;
  readonly labels: ComparisonChartLabels;
}

/** Grouped bars: current value against target for several goals. */
export function MetricComparisonChartClient({
  data,
  unit,
  labels,
}: MetricComparisonChartClientProps) {
  const fmt = useAppFormatters();
  const formatTick = (value: number): string => fmt.number(value);

  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          accessibilityLayer={false}
          data={[...data]}
          margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
        >
          <CartesianGrid stroke={CHART_COLORS.border} vertical={false} />
          <XAxis
            dataKey="label"
            stroke={CHART_COLORS.muted}
            fontSize={AXIS_FONT_SIZE}
            tickLine={false}
            axisLine={{ stroke: CHART_COLORS.border }}
          />
          <YAxis
            tickFormatter={formatTick}
            stroke={CHART_COLORS.muted}
            fontSize={AXIS_FONT_SIZE}
            tickLine={false}
            axisLine={false}
            // Measured from the tick labels, so six-digit values are not clipped.
            width="auto"
          />
          <Tooltip
            formatter={(value, name) => [
              typeof value === 'number' ? withUnit(formatTick(value), unit) : String(value),
              name,
            ]}
            contentStyle={TOOLTIP_STYLE}
            cursor={{ fill: CHART_COLORS.background }}
          />
          <Legend wrapperStyle={{ fontSize: AXIS_FONT_SIZE }} />
          <Bar
            dataKey="value"
            name={labels.actual}
            fill={CHART_SERIES_COLORS[0]}
            radius={BAR_RADIUS}
          />
          <Bar
            dataKey="target"
            name={labels.target}
            fill={CHART_SERIES_COLORS[1]}
            radius={BAR_RADIUS}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
