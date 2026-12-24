import { describe, expect, it } from 'vitest';

import { createComponentCatalog } from '@modules/builder/domain/models/component-catalog';
import type { ComponentDescriptor } from '@modules/builder/domain/models/component-descriptor';
import type { PageConfig } from '@modules/builder/domain/models/page-config';

import { SITE, actorWithRole, builderWorld } from '../support/builder-world';

const components = createComponentCatalog([
  { type: 'events', fields: [{ key: 'datasetId', control: 'dataset', canonicalKind: 'Event' }] },
] as unknown as readonly ComponentDescriptor[]);

const showing = (...datasetIds: string[]) =>
  ({
    type: 'page',
    children: datasetIds.map((datasetId, index) => ({
      id: `n${String(index)}`,
      type: 'events',
      props: datasetId === '' ? {} : { datasetId },
      children: [],
    })),
  }) as unknown as PageConfig;

describe('ListDatasetUsage', () => {
  it('lists the components reading each dataset, and those still waiting with their kind', async () => {
    const world = builderWorld(actorWithRole(SITE, 'editor'), { components });
    world.pages.add({ id: 'home', title: 'Home', config: showing('d1', '', 'd1') });

    const usage = (await world.listDatasetUsage.execute(SITE))._unsafeUnwrap();

    expect(usage).toEqual({
      byDataset: {
        d1: [
          {
            pageId: 'home',
            title: 'Home',
            components: [
              { nodeId: 'n0', type: 'events' },
              { nodeId: 'n2', type: 'events' },
            ],
          },
        ],
      },
      awaiting: [{ pageId: 'home', title: 'Home', nodeId: 'n1', type: 'events', kind: 'Event' }],
      isTruncated: false,
    });
  });

  it('never claims to be complete while a saved page cannot be read', async () => {
    const world = builderWorld(actorWithRole(SITE, 'editor'), { components });
    world.pages.add({ id: 'home', title: 'Home', config: showing('d1') });
    world.pages.add({ id: 'damaged', title: 'Damaged', config: showing('d2') });
    world.pages.unreadable.add('damaged');

    const usage = (await world.listDatasetUsage.execute(SITE))._unsafeUnwrap();

    expect(Object.keys(usage.byDataset)).toEqual(['d1']);
    expect(usage.isTruncated).toBe(true);
  });
});
