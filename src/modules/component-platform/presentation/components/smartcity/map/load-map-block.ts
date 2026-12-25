import type { MapSectionProps } from '@modules/map';
import { DEFAULT_MAP_BOUNDS, SAVED_MAP_LIMITS } from '@modules/map/client';

import { clamp } from '@lib/utils';

import { geoFeatureToMapFeature } from './to-map-feature';

import type {
  ComponentProps,
  RenderContext,
} from '../../../../application/contracts/component-platform-constraints';
import type { LoadContent } from '../../page-renderer/load-content';

interface MapBlockRequest {
  readonly props: ComponentProps<'map'>;
  readonly context: RenderContext;
  readonly loadContent: LoadContent;
  readonly heading: string;
  readonly labels: { readonly primary: string; readonly secondary: string };
}

/** A bound map brings its own content; this block adds none. */
const NO_CONTENT = { origin: { kind: 'unbound' }, layers: [] } as const;

interface InlineDraftRequest {
  readonly props: ComponentProps<'map'>;
  readonly context: RenderContext;
  readonly heading: string;
  readonly config: MapSectionProps['config'];
  readonly layers: ReadonlyArray<{ readonly datasetId: string; readonly label: string }>;
}

/**
 * A published page draws a saved map from the copy its release froze: the map is staged content
 * until a publish, so the stored one must never reach visitors. A map the release does not hold
 * (private, damaged, or never published) draws nothing.
 */
function frozenMapOf(context: RenderContext, savedMapId: string): MapSectionProps['inlineMap'] {
  const frozen = context.publishedMaps?.[savedMapId];
  return frozen === undefined
    ? undefined
    : { websiteId: context.websiteId, mode: 'published', draft: frozen };
}

/** A map configured on the block itself: its settings live in the page, so a release freezes them with it. */
function inlineDraftOf({
  props,
  context,
  heading,
  config,
  layers,
}: InlineDraftRequest): MapSectionProps['inlineMap'] {
  return {
    websiteId: context.websiteId,
    mode: context.mode,
    draft: {
      name: heading,
      description: null,
      settings: {
        ...config,
        layers,
        height: props.height,
        isPublic: context.mode === 'published',
        initialBounds: DEFAULT_MAP_BOUNDS,
        featureLimit: clamp(props.limit, SAVED_MAP_LIMITS.layers, SAVED_MAP_LIMITS.maxFeatures),
      },
    },
  };
}

/**
 * What an unbound map draws: labelled sample features on the canvas, an empty
 * map on a published page, never invented data. `null` when it cannot be loaded.
 */
async function loadUnboundMap({ context, loadContent, labels }: MapBlockRequest) {
  const result = await loadContent({
    kind: 'GeoFeature',
    mode: context.mode,
    websiteId: context.websiteId,
  });
  return result.match(
    ({ items, origin }) => ({
      origin,
      layers: [
        { id: 'primary', label: labels.primary, features: items.map(geoFeatureToMapFeature) },
      ],
    }),
    () => null,
  );
}

/** Saved and inline maps read their own spatial windows; only a map nothing is bound to loads content here. */
export async function loadMapBlock(request: MapBlockRequest) {
  const { props, context, heading, labels } = request;
  const { savedMapId } = props;
  const config = {
    pointStyle: props.pointStyle,
    colorBy: props.colorBy,
    sizeBy: props.sizeBy,
    interaction: props.interaction,
    showFilters: props.showFilters,
    showLegend: props.showLegend,
  };
  if (savedMapId !== undefined) {
    // The editor's canvas and preview read the stored map; only a published page uses the frozen copy.
    const isStoredMapRead = context.mode === 'draft' || context.isPreview === true;
    return {
      config,
      savedMap: isStoredMapRead ? { websiteId: context.websiteId, mapId: savedMapId } : undefined,
      inlineMap: isStoredMapRead ? undefined : frozenMapOf(context, savedMapId),
      unbound: NO_CONTENT,
    };
  }
  const layers = [
    { datasetId: props.primaryDatasetId, label: labels.primary },
    { datasetId: props.secondaryDatasetId, label: labels.secondary },
  ].flatMap(({ datasetId, label }, index, all) => {
    if (datasetId === undefined) {
      return [];
    }
    const isDuplicate = all.slice(0, index).some((prev) => prev.datasetId === datasetId);
    return isDuplicate ? [] : [{ datasetId, label }];
  });
  return layers.length > 0
    ? {
        config,
        savedMap: undefined,
        inlineMap: inlineDraftOf({ props, context, heading, config, layers }),
        unbound: NO_CONTENT,
      }
    : {
        config,
        savedMap: undefined,
        inlineMap: undefined,
        unbound: await loadUnboundMap(request),
      };
}
