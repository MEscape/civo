'use client';

import { Button } from '@components/ui/button';

import { useCookieConsent } from '@hooks/use-cookie-consent';
import { usePointMap } from '@hooks/use-point-map';
import type { MapPoint } from '@hooks/use-point-map';

import { useTranslations } from '@i18n/client';

import { isBlank } from '@lib/utils';

import { MapCanvas } from './map-canvas';

export type { MapPoint, MapPointTone } from '@hooks/use-point-map';

export interface PointMapTiles {
  readonly accessToken: string;
  readonly styleUrl: string;
}

export interface PointMapProps {
  readonly tiles: PointMapTiles;
  /** Keep this array stable between renders (`useMemo`): a new array re-reads every pin. */
  readonly points: readonly MapPoint[];
  /** The pin that is picked out (hovered in a list, say). */
  readonly activeId?: string | null;
  /** A pin was hovered or focused (`id`), or left (`null`). */
  readonly onActiveChange?: (id: string | null) => void;
  /** A pin was pressed. */
  readonly onSelect?: (id: string) => void;
}

function ConsentedPointMap({
  tiles,
  points,
  activeId = null,
  onActiveChange,
  onSelect,
}: PointMapProps) {
  const map = usePointMap({ ...tiles, points, activeId, onActiveChange, onSelect });

  if (map.isFailed) {
    return (
      <p
        role="status"
        className="flex size-full items-center justify-center p-6 text-center text-sm text-copy-muted"
      >
        {map.unavailableLabel}
      </p>
    );
  }
  return (
    <MapCanvas mount={map.mount} synchronize={map.synchronize} loadingLabel={map.loadingLabel} />
  );
}

/**
 * A map with one pin per place, for a list of places beside it or the place a form describes. Pins
 * are real buttons (named by their place, reachable by keyboard), so the map is never the only way to
 * a place. Mapbox loads only after explicit external-media consent (TDDDG § 25).
 */
export function PointMap(props: PointMapProps) {
  const t = useTranslations('app.privacy.externalMapPrompt');
  const { canRenderExternalMaps, allowExternalMedia } = useCookieConsent();
  const hasToken = !isBlank(props.tiles.accessToken);
  const isAllowed = canRenderExternalMaps(hasToken);

  if (!isAllowed) {
    if (!hasToken) {
      return null;
    }
    return (
      <div
        role="region"
        aria-label={t('title')}
        className="flex size-full flex-col items-center justify-center gap-3 rounded-token border border-border bg-surface p-6 text-center"
      >
        <p className="text-sm font-medium text-copy">{t('title')}</p>
        <p className="max-w-md text-xs text-copy-muted">{t('description')}</p>
        <Button type="button" variant="outline" size="sm" onClick={allowExternalMedia}>
          {t('enable')}
        </Button>
      </div>
    );
  }

  return <ConsentedPointMap {...props} />;
}
