import type { ComponentType } from 'react';

import type { MapSectionProps } from '@modules/map';

import { Container, Section, SectionHeading } from '@components/layout/layout-primitives';

import { getTranslations } from '@i18n/server';

import { unique } from '@lib/utils';

import { ContentOriginBadge } from '../../shared/content-origin-badge';
import { ContentState } from '../../shared/content-state';
import { mergeContentOrigins } from '../../shared/merge-content-origins';

import { loadMapBlock } from './load-map-block';

import type {
  ComponentProps,
  RenderContext,
} from '../../../../application/contracts/component-platform-constraints';
import type { LoadContent } from '../../page-renderer/load-content';

interface MapBlockProps {
  readonly props: ComponentProps<'map'>;
  readonly context: RenderContext;
  readonly loadContent: LoadContent;
  /** The map module's section, handed in by `composition.ts`. */
  readonly mapSection: ComponentType<MapSectionProps>;
}

/**
 * Binds the editor's datasets to the map module. The component platform
 * owns WHICH datasets a page uses and how their records are loaded and
 * validated against the canonical contracts; the map owns what is drawn.
 *
 * Only datasets the editor chose are read, by the map module itself.
 */
export async function MapBlock({
  props,
  context,
  loadContent,
  mapSection: MapSection,
}: MapBlockProps) {
  const t = await getTranslations('componentPlatform');
  const heading = props.heading ?? t('map.defaultHeading');

  const { config, savedMap, inlineMap, unbound } = await loadMapBlock({
    props,
    context,
    loadContent,
    heading,
    labels: { primary: t('map.layers.primary'), secondary: t('map.layers.secondary') },
  });
  if (unbound === null) {
    return <ContentState kind="error" heading={heading} />;
  }

  return (
    <Section className="relative">
      <ContentOriginBadge origin={unbound.origin} />
      <Container>
        <SectionHeading>{heading}</SectionHeading>
        <MapSection
          heading={heading}
          layers={unbound.layers}
          config={config}
          savedMap={savedMap}
          inlineMap={inlineMap}
          height={props.height}
          unavailableLayers={0}
          externalMapsEnabled={context.externalMapsEnabled}
        />
      </Container>
      {inlineMap !== undefined && (
        <MapAttribution
          datasetIds={inlineMap.draft.settings.layers.map((layer) => layer.datasetId)}
          context={context}
          loadContent={loadContent}
        />
      )}
    </Section>
  );
}

interface MapAttributionProps extends Pick<MapBlockProps, 'context' | 'loadContent'> {
  readonly datasetIds: readonly string[];
}

/** Licence and freshness of the datasets a map draws: a one-record read each, merged into a single badge. */
async function MapAttribution({ datasetIds, context, loadContent }: MapAttributionProps) {
  const results = await Promise.all(
    unique(datasetIds).map((datasetId) =>
      loadContent({
        kind: 'GeoFeature',
        mode: context.mode,
        websiteId: context.websiteId,
        datasetId,
        limit: 1,
      }),
    ),
  );
  const origin = mergeContentOrigins(
    results.flatMap((result) =>
      result.isOk() && result.value.origin.kind === 'live' ? [result.value.origin] : [],
    ),
  );
  return <ContentOriginBadge origin={origin} />;
}
