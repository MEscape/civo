import { describe, expect, it } from 'vitest';

import { collectNodesLegalRequirements } from '@modules/component-platform/domain/components/collect-legal-requirements';
import { COMPONENT_DEFINITIONS } from '@modules/component-platform/domain/components/component-definitions';
import { createComponentRegistry } from '@modules/component-platform/domain/components/component-registry';

describe('collectNodesLegalRequirements', () => {
  const registry = createComponentRegistry(COMPONENT_DEFINITIONS);

  it('walks nested layouts, skips unknown components, and collects static + prop-aware requirements', () => {
    const requirements = collectNodesLegalRequirements(
      [
        {
          id: 's1',
          type: 'section',
          props: {},
          children: [
            {
              id: 'b1',
              type: 'booking',
              props: {},
            },
            {
              id: 'm1',
              type: 'map',
              props: { primaryDatasetId: 'ds-1', heading: 'Map' },
            },
            {
              id: 'u1',
              type: 'unregisteredWidget',
              props: {},
            },
          ],
        },
        {
          id: 'hero-ext',
          type: 'hero',
          props: {
            title: 'Hero',
            imageUrl: 'https://cdn.example.org/banner.jpg',
          },
        },
        {
          id: 'n1',
          type: 'newsGrid',
          props: { datasetId: 'ds-news' },
        },
      ],
      registry,
    );

    expect(requirements).toEqual([
      'bfsg_electronic_booking',
      'citizen_booking_form',
      'citizen_data_retention',
      'editorial_press_mstv',
      'external_map_tiles',
      'external_media_load',
      'open_data_attribution',
      'transactional_email_notifications',
    ]);
  });

  it('does not add external_media_load when hero uses a same-origin relative path', () => {
    const requirements = collectNodesLegalRequirements(
      [
        {
          id: 'hero-local',
          type: 'hero',
          props: {
            title: 'Local Hero',
            imageUrl: '/media/hero.png',
          },
        },
      ],
      registry,
    );

    expect(requirements).toEqual([]);
  });

  it('does not add external_media_load when hero prefers an uploaded media image over imageUrl', () => {
    const requirements = collectNodesLegalRequirements(
      [
        {
          id: 'hero-media',
          type: 'hero',
          props: {
            title: 'Uploaded Hero',
            image: '11111111-1111-4111-8111-111111111111',
            imageUrl: 'https://cdn.example.org/ignored-fallback.jpg',
          },
        },
      ],
      registry,
    );

    expect(requirements).toEqual([]);
  });

  it('only emits open_data_attribution when datasets are bound and covers civic/smartcity capabilities', () => {
    const unboundMap = collectNodesLegalRequirements(
      [{ id: 'm-empty', type: 'map', props: { heading: 'Map' } }],
      registry,
    );
    expect(unboundMap).toEqual(['external_map_tiles']);

    const civicAndTelemetry = collectNodesLegalRequirements(
      [
        { id: 'c1', type: 'councilBlock', props: { datasetId: 'ds-council' } },
        { id: 't1', type: 'metricTrendChart', props: {} },
        { id: 'g1', type: 'dashboardGrid', props: {} },
      ],
      registry,
    );
    expect(civicAndTelemetry).toEqual([
      'live_telemetry_feed',
      'open_data_attribution',
      'public_officials_directory',
    ]);
  });

  it('ignores hidden nodes and hidden section subtrees that never render on published pages', () => {
    const requirements = collectNodesLegalRequirements(
      [
        {
          id: 'hidden-booking',
          type: 'booking',
          props: { visible: false },
        },
        {
          id: 'hidden-section',
          type: 'section',
          props: { visible: false },
          children: [
            {
              id: 'nested-hero',
              type: 'hero',
              props: { imageUrl: 'https://cdn.example.org/banner.jpg' },
            },
            {
              id: 'nested-map',
              type: 'map',
              props: { primaryDatasetId: 'ds-1' },
            },
          ],
        },
      ],
      registry,
    );

    expect(requirements).toEqual([]);
  });
});
