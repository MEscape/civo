import { BUILDER_ERROR_CODES } from '../../application/contracts/builder-constraints';

import {
  editRedone,
  editUndone,
  propsUpdated,
  saveFailed,
  saveStarted,
  saveSucceeded,
  snapshotCommitted,
} from './builder-actions';

import type { UnknownAction } from '@reduxjs/toolkit';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface SaveState {
  readonly status: SaveStatus;
  readonly errorCode: string | null;
}

const INITIAL_SAVE_STATE: SaveState = { status: 'idle', errorCode: null };

function isDocumentEditAction(action: UnknownAction): boolean {
  return (
    snapshotCommitted.match(action) ||
    propsUpdated.match(action) ||
    editUndone.match(action) ||
    editRedone.match(action)
  );
}

/**
 * Dirtiness is not stored here: it is derived from the document history.
 * A subsequent edit or undo clears transient save errors so stale errors never
 * linger; a version conflict stays visible with its Reload action because the
 * loaded revision remains stale until reloaded.
 */
export function saveReducer(
  state: SaveState = INITIAL_SAVE_STATE,
  action: UnknownAction,
): SaveState {
  if (saveStarted.match(action)) {
    return { status: 'saving', errorCode: null };
  }
  if (saveSucceeded.match(action)) {
    return { status: 'saved', errorCode: null };
  }
  if (saveFailed.match(action)) {
    return { status: 'error', errorCode: action.payload };
  }
  if (
    state.status === 'error' &&
    state.errorCode !== BUILDER_ERROR_CODES.pageVersionConflict &&
    isDocumentEditAction(action)
  ) {
    return INITIAL_SAVE_STATE;
  }
  return state;
}
