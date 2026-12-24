import type { NotFoundAppError, ValidationAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResult } from '@lib/result';
import { insertItem, isDefined, removeFromForest, updateForest } from '@lib/utils';
import type { JsonValue } from '@lib/utils';

import {
  BUILDER_VALIDATION_CODES as CODES,
  fieldValidationFailed,
  pageNodeNotFound,
  placementRejected,
} from '../errors/builder-errors';
import { deriveNodeId, parseIdSeed } from '../models/ids';
import { isWithinDepthLimit, isWithinNodeLimit } from '../models/page-node';

import {
  PAGE_TREE,
  collectNodeTypes,
  findNode,
  flattenNodes,
  isInSubtree,
  locateNode,
} from './tree-queries';

import type { NodeLocation } from './tree-queries';
import type { ComponentCatalog, NestingPolicy } from '../models/component-catalog';
import type { NodeBlueprint } from '../models/component-descriptor';
import type { PageNodeId } from '../models/ids';
import type { PageNode, PageNodeProps, PageNodePropsPatch } from '../models/page-node';

/*
 * Pure page-tree operations. Deterministic, never mutating, independent of
 * React, the DOM and Redux, so the same code backs the client editor, a
 * server-side transformation and tests. Every operation that can be refused
 * returns an `AppResult` instead of silently returning the old tree.
 *
 * All operations work on a forest (the page root, or any node's children).
 * Unchanged subtrees keep their identity (structural sharing, provided by
 * the `@lib/utils` forest helpers), which is what lets `isDirty` and
 * memoized renderers rely on reference equality.
 *
 * Depth is zero-based: root nodes sit at depth 0.
 */

export type NodeOperationError = NotFoundAppError | ValidationAppError;

/** A concrete insertion point. `index` counts siblings AFTER any removal. */
export interface Placement {
  readonly parentId: PageNodeId | null;
  readonly index: number;
}

/** A tree after a component was added, with the node the editor should focus next. */
export interface InsertedComponent {
  readonly tree: readonly PageNode[];
  readonly newNodeId: PageNodeId;
}

/** Pass as `index` to append; insertion clamps it to the sibling count. */
export const APPEND_INDEX = Number.MAX_SAFE_INTEGER;

function updateNodes(
  nodes: readonly PageNode[],
  transform: (node: PageNode) => PageNode,
): readonly PageNode[] {
  return updateForest(nodes, PAGE_TREE, transform);
}

function removeSubtree(nodes: readonly PageNode[], nodeId: PageNodeId): readonly PageNode[] {
  return removeFromForest(nodes, PAGE_TREE, (node) => node.id === nodeId);
}

/** Mechanical insertion with no checks; callers have already validated the placement. */
function insertAt(
  nodes: readonly PageNode[],
  node: PageNode,
  placement: Placement,
): readonly PageNode[] {
  if (placement.parentId === null) {
    return insertItem(nodes, placement.index, node);
  }
  return updateNodes(nodes, (current) =>
    current.id === placement.parentId
      ? {
          ...current,
          children: insertItem(current.children, placement.index, node),
        }
      : current,
  );
}

function requireLocation(
  nodes: readonly PageNode[],
  nodeId: PageNodeId,
): AppResult<NodeLocation, NotFoundAppError> {
  const location = locateNode(nodes, nodeId);
  return location === null ? err(pageNodeNotFound()) : ok(location);
}

function resolveParent(
  nodes: readonly PageNode[],
  parentId: PageNodeId | null,
): AppResult<PageNode | null, NotFoundAppError> {
  if (parentId === null) {
    return ok(null);
  }
  const parent = findNode(nodes, parentId);
  return parent === null ? err(pageNodeNotFound()) : ok(parent);
}

/** True when any id in `candidate`'s subtree already exists in `nodes`. */
function collidesWithIds(nodes: readonly PageNode[], candidate: PageNode): boolean {
  const existing = new Set(flattenNodes(nodes).map((entry) => entry.node.id));
  return flattenNodes([candidate]).some((entry) => existing.has(entry.node.id));
}

/** True when adding `added` would put a component that fits once on a page there a second time. */
function repeatsSingleton(
  nodes: readonly PageNode[],
  added: PageNode,
  catalog: ComponentCatalog,
): boolean {
  const present = new Set(collectNodeTypes(nodes));
  return collectNodeTypes([added]).some(
    (type) => present.has(type) && catalog.describe(type)?.isSingleton === true,
  );
}

/** The editor refuses what a save would reject, so the user finds out immediately. */
function checkTreeLimits(
  tree: readonly PageNode[],
): AppResult<readonly PageNode[], ValidationAppError> {
  const flat = flattenNodes(tree);
  if (!isWithinNodeLimit(flat.length)) {
    return err(fieldValidationFailed('tree', CODES.nodeLimitExceeded));
  }
  if (flat.some((entry) => !isWithinDepthLimit(entry.depth))) {
    return err(fieldValidationFailed('tree', CODES.depthLimitExceeded));
  }
  return ok(tree);
}

function createOrdinalCounter(): () => number {
  let ordinal = 0;
  return () => {
    ordinal += 1;
    return ordinal;
  };
}

/** Assigns ids in pre-order (see `deriveNodeId`), so a node's id never depends on its descendants. */
function withDerivedIds(source: NodeBlueprint, seed: string, nextOrdinal: () => number): PageNode {
  const id = deriveNodeId(source.type, seed, nextOrdinal());
  return {
    id,
    type: source.type,
    props: source.props,
    children: source.children.map((child) => withDerivedIds(child, seed, nextOrdinal)),
  };
}

/** Instantiates a component's default blueprint with fresh, seed-derived ids. */
export function createNodeFromBlueprint(
  blueprint: NodeBlueprint,
  idSeed: string,
): AppResult<PageNode, ValidationAppError> {
  return parseIdSeed(idSeed).map((seed) => withDerivedIds(blueprint, seed, createOrdinalCounter()));
}

/**
 * Inserts a new node. Refused when an id already exists, the parent is
 * missing, nesting is not allowed or the tree would exceed its limits.
 */
export function insertNode(
  nodes: readonly PageNode[],
  { node: newNode, placement }: { readonly node: PageNode; readonly placement: Placement },
  policy: NestingPolicy,
): AppResult<readonly PageNode[], NodeOperationError> {
  return resolveParent(nodes, placement.parentId).andThen(
    (parent): AppResult<readonly PageNode[], NodeOperationError> => {
      const isRejected =
        collidesWithIds(nodes, newNode) || !policy.canNest(parent?.type ?? null, newNode.type);
      if (isRejected) {
        return err(placementRejected());
      }
      return checkTreeLimits(insertAt(nodes, newNode, placement));
    },
  );
}

/**
 * "Add a fresh component here": instantiates the component's default
 * blueprint and inserts it. The one definition shared by click-to-add and
 * drag from the palette, so the two cannot drift.
 */
export function insertNewComponent(input: {
  readonly nodes: readonly PageNode[];
  readonly catalog: ComponentCatalog;
  readonly componentType: string;
  readonly placement: Placement;
  readonly idSeed: string;
}): AppResult<InsertedComponent, NodeOperationError> {
  const { nodes, catalog, componentType, placement, idSeed } = input;
  const descriptor = catalog.describe(componentType);
  if (descriptor === null) {
    return err(fieldValidationFailed('type', CODES.nodeTypeUnknown));
  }
  return createNodeFromBlueprint(descriptor.blueprint, idSeed).andThen(
    (node): AppResult<InsertedComponent, NodeOperationError> =>
      repeatsSingleton(nodes, node, catalog)
        ? err(fieldValidationFailed('type', CODES.singletonExceeded))
        : insertNode(nodes, { node, placement }, catalog).map((tree) => ({
            tree,
            newNodeId: node.id,
          })),
  );
}

/** Removes a node and its subtree. */
export function removeNode(
  nodes: readonly PageNode[],
  nodeId: PageNodeId,
): AppResult<readonly PageNode[], NotFoundAppError> {
  return requireLocation(nodes, nodeId).map(() => removeSubtree(nodes, nodeId));
}

function mergeProps(current: PageNodeProps, patch: PageNodePropsPatch): PageNodeProps {
  const merged: Record<string, JsonValue> = {};
  for (const [key, value] of Object.entries({ ...current, ...patch })) {
    if (isDefined(value)) {
      merged[key] = value;
    }
  }
  return merged;
}

/** Applies a prop patch; unrelated props are preserved, `undefined` values remove their key. */
export function updateNodeProps(
  nodes: readonly PageNode[],
  nodeId: PageNodeId,
  patch: PageNodePropsPatch,
): AppResult<readonly PageNode[], NotFoundAppError> {
  return requireLocation(nodes, nodeId).map(() =>
    updateNodes(nodes, (node) =>
      node.id === nodeId ? { ...node, props: mergeProps(node.props, patch) } : node,
    ),
  );
}

/**
 * Where a node lands when it moves one step among its siblings, or `null` at
 * either end (it does not leave its parent).
 */
export function stepPlacement(
  nodes: readonly PageNode[],
  nodeId: PageNodeId,
  direction: -1 | 1,
): Placement | null {
  const location = locateNode(nodes, nodeId);
  if (location === null) {
    return null;
  }
  const index = location.index + direction;
  return index < 0 || index >= location.siblings.length
    ? null
    : { parentId: location.parentId, index };
}

/**
 * Moves a node to `placement` (index counted after the node is lifted out).
 * Refused when the target is the node itself or inside its own subtree (a
 * cycle), when nesting is not allowed or when the depth limit would break.
 */
export function moveNode(
  nodes: readonly PageNode[],
  { nodeId, placement }: { readonly nodeId: PageNodeId; readonly placement: Placement },
  policy: NestingPolicy,
): AppResult<readonly PageNode[], NodeOperationError> {
  const located = requireLocation(nodes, nodeId);
  if (located.isErr()) {
    return err(located.error);
  }
  const parentResult = resolveParent(nodes, placement.parentId);
  if (parentResult.isErr()) {
    return err(parentResult.error);
  }

  const location = located.value;
  const parent = parentResult.value;
  const isCycle =
    parent !== null && (parent.id === nodeId || isInSubtree(location.node, parent.id));
  if (isCycle || !policy.canNest(parent?.type ?? null, location.node.type)) {
    return err(placementRejected());
  }
  return checkTreeLimits(insertAt(removeSubtree(nodes, nodeId), location.node, placement));
}

/**
 * Duplicates a node and its whole subtree right after the original. Every
 * clone gets a fresh id derived from `idSeed`: ids are never copied. A seed
 * that was used before collides and is refused, and so is a singleton or a
 * container holding one.
 */
export function duplicateNode(
  nodes: readonly PageNode[],
  { nodeId, idSeed }: { readonly nodeId: PageNodeId; readonly idSeed: string },
  catalog: ComponentCatalog,
): AppResult<InsertedComponent, NodeOperationError> {
  const located = requireLocation(nodes, nodeId);
  if (located.isErr()) {
    return err(located.error);
  }
  const location = located.value;
  if (repeatsSingleton(nodes, location.node, catalog)) {
    return err(fieldValidationFailed('type', CODES.singletonExceeded));
  }
  const seedResult = parseIdSeed(idSeed);
  if (seedResult.isErr()) {
    return err(seedResult.error);
  }

  const clone = withDerivedIds(location.node, seedResult.value, createOrdinalCounter());
  if (collidesWithIds(nodes, clone)) {
    return err(fieldValidationFailed('idSeed', CODES.idSeedReused));
  }
  const tree = insertAt(nodes, clone, {
    parentId: location.parentId,
    index: location.index + 1,
  });
  return checkTreeLimits(tree).map((checked) => ({
    tree: checked,
    newNodeId: clone.id,
  }));
}

/**
 * Where selection goes after `removedId` is deleted: the next sibling, else
 * the previous, else the parent, else nothing. Unchanged when something
 * else was selected.
 */
export function nextSelectionAfterRemoval(
  nodes: readonly PageNode[],
  removedId: PageNodeId,
  selectedId: PageNodeId | null,
): PageNodeId | null {
  if (selectedId !== removedId) {
    return selectedId;
  }
  const location = locateNode(nodes, removedId);
  if (location === null) {
    return null;
  }
  return (
    location.siblings[location.index + 1]?.id ??
    location.siblings[location.index - 1]?.id ??
    location.parentId
  );
}
