'use client';

import { useState, useTransition } from 'react';

import { MAX_LIST_OFFSET } from '../../application/contracts/component-platform-constraints';
import { readTrendWindowAction } from '../actions/read-trend-window-action';

import type { TrendWindowDto } from '../dto/trend-window-dto';

interface TrendWindowSource {
  readonly websiteId: string;
  readonly datasetId: string;
  readonly series: string | null;
  readonly category: string | undefined;
}

interface TrendWindowBounds {
  readonly min: number;
  readonly max: number;
}

interface UseTrendWindowInput {
  readonly initial: TrendWindowDto;
  readonly source: TrendWindowSource;
  readonly initialLimit: number;
  readonly bounds: TrendWindowBounds;
}

interface TrendView {
  readonly limit: number;
  readonly offset: number;
}

/**
 * Manages interactive zoom and pan windows over a published trend chart.
 * Preserves the previous data when a window is empty or fails to load,
 * guards against exceeding `MAX_LIST_OFFSET`, and handles transport errors.
 */
export function useTrendWindow({ initial, source, initialLimit, bounds }: UseTrendWindowInput) {
  const [isPending, startTransition] = useTransition();
  const [view, setView] = useState<TrendView>({ limit: initialLimit, offset: 0 });
  const [data, setData] = useState<TrendWindowDto>(initial);
  const [hasFailed, setHasFailed] = useState(false);

  function moveTo(next: TrendView): void {
    setHasFailed(false);
    startTransition(async () => {
      try {
        const result = await readTrendWindowAction({ ...source, ...next });
        if (!result.ok || result.data.points.length === 0) {
          setHasFailed(true);
          return;
        }
        setView(next);
        setData(result.data);
      } catch {
        setHasFailed(true);
      }
    });
  }

  return {
    isPending,
    data,
    hasFailed,
    isZoomInBlocked: isPending || view.limit <= bounds.min,
    isZoomOutBlocked: isPending || view.limit >= bounds.max,
    isEarlierBlocked: isPending || !data.hasMore || view.offset + view.limit > MAX_LIST_OFFSET,
    isLaterBlocked: isPending || view.offset === 0,
    onZoomIn: () => {
      moveTo({ ...view, limit: Math.max(bounds.min, Math.floor(view.limit / 2)) });
    },
    onZoomOut: () => {
      moveTo({ ...view, limit: Math.min(bounds.max, view.limit * 2) });
    },
    onEarlier: () => {
      moveTo({ ...view, offset: view.offset + view.limit });
    },
    onLater: () => {
      moveTo({ ...view, offset: Math.max(0, view.offset - view.limit) });
    },
  };
}
