import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useMapExplorer } from '@modules/map/presentation/hooks/use-map-explorer';

import { buildConsentRecord, CONSENT_STORAGE_KEY, serializeConsentRecord } from '@lib/privacy';

import { prepareMap } from '../../fixtures';

const TILES = { accessToken: 'pk.test', styleUrl: 'mapbox://styles/mapbox/light-v11' };

describe('useMapExplorer', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keeps an empty windowed map visible as a consent-gated map frame without external tiles', () => {
    const emptyModel = prepareMap([], {
      pointStyle: 'circles',
      interaction: 'details',
      showFilters: true,
      showLegend: false,
    });

    const { result } = renderHook(() =>
      useMapExplorer({
        model: emptyModel,
        interaction: 'details',
        tiles: TILES,
        isWindowed: true,
        showLegend: false,
      }),
    );

    expect(emptyModel.featureCount).toBe(0);
    expect(result.current.needsExternalMapConsent).toBe(true);
    expect(result.current.canvasTiles).toBeNull();
    expect(result.current.hasMapContent).toBe(true);
  });

  it('resets prior failed canvas status so granting external map consent retries tile rendering', () => {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      serializeConsentRecord(
        buildConsentRecord(
          { analytics: false, externalMedia: true, telemetryReplay: false, marketing: false },
          'banner_accept_all',
          { updatedAt: new Date().toISOString() },
        ),
      ),
    );
    const model = prepareMap([], {
      pointStyle: 'circles',
      interaction: 'details',
      showFilters: false,
      showLegend: false,
    });

    const initialTiles: typeof TILES | null = TILES;
    const { result, rerender } = renderHook(
      ({ tiles }) =>
        useMapExplorer({
          model,
          interaction: 'details',
          tiles,
          isWindowed: true,
          showLegend: false,
        }),
      { initialProps: { tiles: initialTiles } },
    );

    act(() => {
      result.current.setCanvasStatus('failed');
    });
    expect(result.current.hasCanvasFailed).toBe(true);
    expect(result.current.canvasTiles).toBeNull();

    // Switching to updated tile configuration generates a new attemptKey and clears prior failure.
    const nextTiles = { accessToken: 'pk.test-v2', styleUrl: 'mapbox://styles/mapbox/streets-v12' };
    rerender({ tiles: nextTiles });
    expect(result.current.hasCanvasFailed).toBe(false);
    expect(result.current.canvasTiles).toEqual(nextTiles);
  });

  it('retries cleanly when external map consent transitions from denied to granted', () => {
    const model = prepareMap([], {
      pointStyle: 'circles',
      interaction: 'details',
      showFilters: false,
      showLegend: false,
    });
    vi.stubGlobal('location', window.location);

    const { result } = renderHook(() =>
      useMapExplorer({
        model,
        interaction: 'details',
        tiles: TILES,
        isWindowed: true,
        showLegend: false,
      }),
    );

    expect(result.current.needsExternalMapConsent).toBe(true);
    act(() => {
      result.current.allowExternalMaps();
    });
    expect(result.current.needsExternalMapConsent).toBe(false);
    expect(result.current.canvasTiles).toEqual(TILES);
    expect(result.current.hasCanvasFailed).toBe(false);
  });
});
