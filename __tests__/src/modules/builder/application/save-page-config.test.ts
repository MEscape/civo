import { describe, expect, it } from 'vitest';

import {
  BUILDER_ERROR_CODES,
  BUILDER_VALIDATION_CODES,
} from '@modules/builder/domain/errors/builder-errors';
import { createComponentCatalog } from '@modules/builder/domain/models/component-catalog';
import type { ComponentDescriptor } from '@modules/builder/domain/models/component-descriptor';
import type { PageConfig } from '@modules/builder/domain/models/page-config';

import { SITE, actorWithRole, builderWorld, pageUuid } from '../support/builder-world';

const components = createComponentCatalog([
  { type: 'text', isAllowedAtRoot: true, allowedChildTypes: [], municipalPropKeys: ['body'] },
] as unknown as readonly ComponentDescriptor[]);

const PAGE = pageUuid(1);
const node = (id: string, type: string, props: Record<string, unknown> = {}) => ({
  id,
  type,
  props,
  children: [],
});
const page = (...children: Array<ReturnType<typeof node>>) =>
  ({ type: 'page', children }) as unknown as PageConfig;

/** A stored page that still holds a component the catalog no longer knows. */
const STORED = page(node('n1', 'text', { body: 'Hello', tone: 'plain' }), node('n2', 'removed'));

function worldOf(role: 'editor' | 'contributor') {
  const world = builderWorld(actorWithRole(SITE, role), { components });
  world.pages.add({ id: PAGE, config: STORED });
  const save = (config: PageConfig) =>
    world.savePageConfig.execute({
      websiteId: SITE,
      pageId: PAGE,
      expectedVersion: 1,
      config,
    });
  return { world, save };
}

describe('SavePageConfig: what each role may save', () => {
  it('lets someone who may restructure change structure and any prop', async () => {
    const { world, save } = worldOf('editor');

    const saved = await save(page(node('n9', 'text'), node('n1', 'text', { tone: 'loud' })));

    expect(saved._unsafeUnwrap().version).toBe(2);
    expect(world.events.map((event) => event.type)).toEqual(['page.config_saved']);
  });

  it('refuses a component the catalog does not know from someone who may restructure', async () => {
    const { world, save } = worldOf('editor');

    const refused = (await save(STORED))._unsafeUnwrapErr();

    expect(refused).toMatchObject({
      fieldErrors: { 'children.1.type': [BUILDER_VALIDATION_CODES.nodeTypeUnknown] },
    });
    expect(world.pages.saved).toEqual([]);
    expect(world.events).toEqual([]);
  });

  it('lets a contributor edit content, also on a page holding a removed component', async () => {
    const { world, save } = worldOf('contributor');

    const saved = await save(
      page(node('n1', 'text', { body: 'Changed', tone: 'plain' }), node('n2', 'removed')),
    );

    expect(saved.isOk()).toBe(true);
    expect(world.pages.saved).toEqual([PAGE]);
  });

  it.each([
    [
      'structure',
      page(node('n1', 'text', { body: 'Hello', tone: 'plain' })),
      BUILDER_ERROR_CODES.structureChangeNotPermitted,
    ],
    [
      'a prop that is not theirs',
      page(node('n1', 'text', { body: 'Hello', tone: 'loud' }), node('n2', 'removed')),
      BUILDER_ERROR_CODES.propChangeNotPermitted,
    ],
  ])('refuses and records a contributor changing %s', async (_what, config, code) => {
    const { world, save } = worldOf('contributor');

    expect((await save(config))._unsafeUnwrapErr().code).toBe(code);
    expect(world.pages.saved).toEqual([]);
    expect(world.events).toEqual([
      expect.objectContaining({
        type: 'page.edit_scope_violation',
        tenantId: SITE,
        pageId: PAGE,
        errorCode: code,
      }),
    ]);
  });
});
