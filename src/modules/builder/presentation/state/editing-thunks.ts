import type { AppResult } from '@lib/result';

import { BUILDER_ERROR_CODES } from '../../application/contracts/builder-constraints';
import {
  APPEND_INDEX,
  duplicateNode,
  findNode,
  insertNewComponent,
  moveNode,
  nextSelectionAfterRemoval,
  removeNode,
  resolvePlacement,
  stepPlacement,
} from '../../application/contracts/editor-model';

import { noticeRaised } from './builder-actions';
import { commit } from './node-edit-commit';

import type { BuilderThunkExtra } from './builder-store';
import type { BuilderThunk } from './builder-thunk';
import type {
  ActiveDrag,
  ComponentCatalog,
  DropTarget,
  EditorSnapshot,
  InsertedComponent,
  NodeOperationError,
  PageNodeId,
  Placement,
} from '../../application/contracts/editor-model';

/**
 * Every change to the page's structure runs through here: refused with a notice when this session
 * may not restructure pages, whoever calls it (a button, a shortcut, a drag). The edit answers the
 * document's next state, or `null` when there is nothing to do.
 */
function restructure(
  edit: (
    present: EditorSnapshot,
    extra: BuilderThunkExtra,
  ) => AppResult<EditorSnapshot, NodeOperationError> | null,
): BuilderThunk {
  return (dispatch, getState, extra) => {
    const { document, ui } = getState();
    if (!ui.canRestructure) {
      dispatch(noticeRaised(BUILDER_ERROR_CODES.structureChangeNotPermitted));
      return;
    }
    const outcome = edit(document.history.present, extra);
    if (outcome !== null) {
      dispatch(commit(outcome));
    }
  };
}

function toSnapshot(inserted: InsertedComponent): EditorSnapshot {
  return { children: inserted.tree, selectedNodeId: inserted.newNodeId };
}

/**
 * Click-to-add goes to the page root when the component may live there, else
 * into the selected container. The root is also the answer when neither takes
 * it: inserting there is refused with the reason.
 */
function resolveAppendPlacement(
  { children, selectedNodeId }: EditorSnapshot,
  componentType: string,
  catalog: ComponentCatalog,
): Placement {
  const selected = selectedNodeId === null ? null : findNode(children, selectedNodeId);
  const goesIntoSelected =
    selected !== null &&
    !catalog.canNest(null, componentType) &&
    catalog.canNest(selected.type, componentType);
  return { parentId: goesIntoSelected ? selected.id : null, index: APPEND_INDEX };
}

export function insertComponent(componentType: string): BuilderThunk {
  return restructure((present, { catalog, createIdSeed }) =>
    insertNewComponent({
      nodes: present.children,
      catalog,
      componentType,
      placement: resolveAppendPlacement(present, componentType, catalog),
      idSeed: createIdSeed(),
    }).map(toSnapshot),
  );
}

export function removeNodeById(nodeId: PageNodeId): BuilderThunk {
  return restructure(({ children, selectedNodeId }) =>
    removeNode(children, nodeId).map((tree) => ({
      children: tree,
      selectedNodeId: nextSelectionAfterRemoval(children, nodeId, selectedNodeId),
    })),
  );
}

export function removeSelectedNode(): BuilderThunk {
  return (dispatch, getState) => {
    const { selectedNodeId } = getState().document.history.present;
    if (selectedNodeId !== null) {
      dispatch(removeNodeById(selectedNodeId));
    }
  };
}

export function duplicateNodeById(nodeId: PageNodeId): BuilderThunk {
  return restructure(({ children }, { catalog, createIdSeed }) =>
    duplicateNode(children, { nodeId, idSeed: createIdSeed() }, catalog).map(toSnapshot),
  );
}

/** Moves a node one step among its siblings; a no-op at the ends. */
export function moveNodeBy(nodeId: PageNodeId, direction: -1 | 1): BuilderThunk {
  return restructure(({ children, selectedNodeId }, { catalog }) => {
    const placement = stepPlacement(children, nodeId, direction);
    return placement === null
      ? null
      : moveNode(children, { nodeId, placement }, catalog).map((tree) => ({
          children: tree,
          selectedNodeId,
        }));
  });
}

/** Applies a finished drag: inserts a palette component or moves an existing node. */
export function applyDrop(source: ActiveDrag, target: DropTarget): BuilderThunk {
  return restructure(({ children }, { catalog, createIdSeed }) => {
    const { id: movedId, type } = source;
    return resolvePlacement(children, movedId, target).andThen(
      (placement): AppResult<EditorSnapshot, NodeOperationError> =>
        movedId === null
          ? insertNewComponent({
              nodes: children,
              catalog,
              componentType: type,
              placement,
              idSeed: createIdSeed(),
            }).map(toSnapshot)
          : moveNode(children, { nodeId: movedId, placement }, catalog).map((tree) => ({
              children: tree,
              selectedNodeId: movedId,
            })),
    );
  });
}
