import type { AppResult } from '@lib/result';
import { isDefined } from '@lib/utils';

import {
  pickDistribution,
  pickSeries,
} from '../../../../application/contracts/component-platform-constraints';
import { mergeContentOrigins } from '../../shared/merge-content-origins';

import type {
  ContentOf,
  PickedDistribution,
  PickedSeries,
} from '../../../../application/contracts/component-platform-constraints';
import type {
  ContentListView,
  ContentLoadError,
  ContentOrigin,
} from '../../../../application/contracts/content-views';

/** What the dashboard's parts show, and the origin its badge reports. */
export interface DashboardPanels {
  readonly figures: ReadonlyArray<ContentOf<'SmartCityMetric'>>;
  readonly series: PickedSeries | null;
  readonly distribution: PickedDistribution | null;
  readonly origin: ContentOrigin;
}

type Loaded<K extends 'SmartCityMetric' | 'SmartCityObservation' | 'SmartCityBreakdownEntry'> =
  AppResult<ContentListView<K>, ContentLoadError>;

/** A part's content, or `null` when it was not requested or failed to load. */
function valueOrNull<T>(result: AppResult<T, ContentLoadError> | null): T | null {
  return result?.isOk() ? result.value : null;
}

/**
 * The parts of a dashboard. A failing part is left out rather than taking
 * the whole dashboard down.
 */
export function dashboardPanels(
  metrics: Loaded<'SmartCityMetric'> | null,
  observations: Loaded<'SmartCityObservation'> | null,
  parts: Loaded<'SmartCityBreakdownEntry'> | null,
): DashboardPanels {
  const figures = valueOrNull(metrics);
  const trend = valueOrNull(observations);
  const breakdown = valueOrNull(parts);
  return {
    figures: figures?.items ?? [],
    series: trend === null ? null : pickSeries(trend.items, null),
    distribution: breakdown === null ? null : pickDistribution(breakdown.items, null),
    origin: mergeContentOrigins(
      [figures?.origin, trend?.origin, breakdown?.origin].filter(isDefined),
    ),
  };
}
