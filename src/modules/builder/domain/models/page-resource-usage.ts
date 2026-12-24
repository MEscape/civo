import { unique } from '@lib/utils';

import { flattenNodes } from '../tree/tree-queries';

import type { ComponentCatalog } from './component-catalog';
import type { PropFieldDescriptor } from './component-descriptor';
import type { PageConfig } from './page-config';
import type { PageNode } from './page-node';

/*
 * Which datasets, saved maps and uploaded files a page uses, and which of its
 * components still wait for one. Everything is found through the catalog's
 * field descriptions; a component the catalog no longer knows uses nothing.
 */

/** One component of a page, as every answer here names it. */
export interface ComponentReference {
  readonly nodeId: string;
  readonly type: string;
}

/** One component of a page that uses a dataset, a saved map or an uploaded file. */
export interface ResourceUse extends ComponentReference {
  readonly resourceId: string;
}

/** A component that reads a kind of data but has no dataset chosen yet, so it shows sample data. */
interface ComponentAwaitingData extends ComponentReference {
  /** The content kind its dataset field asks for. */
  readonly kind: string;
}

type Fields = readonly PropFieldDescriptor[];

/** Asks every component of the page, in render order. */
function askComponents<T>(
  config: PageConfig,
  catalog: ComponentCatalog,
  ask: (node: PageNode, fields: Fields) => readonly T[],
): readonly T[] {
  return flattenNodes(config.children).flatMap(({ node }) =>
    ask(node, catalog.describe(node.type)?.fields ?? []),
  );
}

/** The ids a field holds: one, a list of them, or none while nothing is chosen (blank counts as unset). */
function chosenIds(node: PageNode, field: PropFieldDescriptor): readonly string[] {
  const value = node.props[field.key];
  const entries: readonly unknown[] = Array.isArray(value) ? value : [value];
  return entries.filter((entry): entry is string => typeof entry === 'string' && entry !== '');
}

function referenceTo(node: PageNode): ComponentReference {
  return { nodeId: node.id, type: node.type };
}

/** One use per resource, however many of the component's fields name it. */
function usesOf(node: PageNode, fields: Fields): readonly ResourceUse[] {
  return unique(fields.flatMap((field) => chosenIds(node, field))).map((resourceId) => ({
    ...referenceTo(node),
    resourceId,
  }));
}

function isMapField(field: PropFieldDescriptor): boolean {
  return field.control === 'map';
}

function isDatasetField(field: PropFieldDescriptor): boolean {
  return field.control === 'dataset' || field.control === 'datasets';
}

/**
 * Every component of the page that reads a dataset: a `dataset` field holds one id, a `datasets`
 * field a list of them. A component with a saved map chosen reads the map's data, not its own.
 */
export function datasetUsesOf(
  config: PageConfig,
  catalog: ComponentCatalog,
): readonly ResourceUse[] {
  return askComponents(config, catalog, (node, fields) => {
    const showsSavedMap = fields.some(
      (field) => isMapField(field) && chosenIds(node, field).length > 0,
    );
    return showsSavedMap ? [] : usesOf(node, fields.filter(isDatasetField));
  });
}

/** Every component of the page that places a saved map. */
export function savedMapUsesOf(
  config: PageConfig,
  catalog: ComponentCatalog,
): readonly ResourceUse[] {
  return askComponents(config, catalog, (node, fields) => usesOf(node, fields.filter(isMapField)));
}

/** Every component of the page that shows an uploaded file. */
export function mediaUsesOf(config: PageConfig, catalog: ComponentCatalog): readonly ResourceUse[] {
  return askComponents(config, catalog, (node, fields) =>
    usesOf(
      node,
      fields.filter((field) => field.control === 'media'),
    ),
  );
}

/** The page's components that can place a saved map but have none chosen: where a new map goes next. */
export function mapsAwaitingChoiceOf(
  config: PageConfig,
  catalog: ComponentCatalog,
): readonly ComponentReference[] {
  return askComponents(config, catalog, (node, fields) =>
    fields.some((field) => isMapField(field) && chosenIds(node, field).length === 0)
      ? [referenceTo(node)]
      : [],
  );
}

/**
 * The page's components still waiting for data: a `dataset` or `datasets`
 * field with nothing chosen, once per kind asked for. A component reading two
 * kinds (news and events side by side) waits for each on its own, so it is
 * listed for each empty field, not only its first.
 */
export function componentsAwaitingDataOf(
  config: PageConfig,
  catalog: ComponentCatalog,
): readonly ComponentAwaitingData[] {
  return askComponents(config, catalog, (node, fields) => {
    // A map component takes its data from a saved map, chosen in its own picker (`mapsAwaitingChoiceOf`).
    if (fields.some(isMapField)) {
      return [];
    }
    const kinds = fields.flatMap((field) =>
      isDatasetField(field) && field.canonicalKind !== null && chosenIds(node, field).length === 0
        ? [field.canonicalKind]
        : [],
    );
    return unique(kinds).map((kind) => ({ ...referenceTo(node), kind }));
  });
}
