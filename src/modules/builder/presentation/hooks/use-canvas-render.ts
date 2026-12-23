import { startTransition, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { requestDraftRender } from '../render/request-draft-render';
import { useBuilderSelector } from '../state/builder-hooks';
import { selectPageId, selectWebsiteId } from '../state/builder-selectors';

import type { PageNode } from '../../application/contracts/editor-model';

const RENDER_DEBOUNCE_MS = 250;

interface CanvasRenderState {
  readonly node: ReactNode;
  readonly isRendering: boolean;
  readonly errorCode: string | null;
}

const EMPTY_STATE: CanvasRenderState = {
  node: null,
  isRendering: false,
  errorCode: null,
};

const INITIAL_STATE: CanvasRenderState = {
  node: null,
  isRendering: true,
  errorCode: null,
};

/**
 * Debounce-renders the draft through the server, so rapid prop edits do
 * not cost a round trip per keystroke. Empty pages skip the round trip
 * completely and reset rendered state immediately so deleting the last node
 * and adding a new one never resurrects stale markup or collapses to blank.
 */
export function useCanvasRender(
  children: readonly PageNode[],
  view: 'canvas' | 'preview' = 'canvas',
): CanvasRenderState {
  const websiteId = useBuilderSelector(selectWebsiteId);
  const pageId = useBuilderSelector(selectPageId);
  const isEmpty = children.length === 0;
  const [wasEmpty, setWasEmpty] = useState(isEmpty);
  const [state, setState] = useState<CanvasRenderState>(isEmpty ? EMPTY_STATE : INITIAL_STATE);

  if (wasEmpty !== isEmpty) {
    setWasEmpty(isEmpty);
    setState(isEmpty ? EMPTY_STATE : INITIAL_STATE);
  }

  useEffect(() => {
    if (isEmpty) {
      return undefined;
    }
    let isCurrent = true;
    const timeout = setTimeout(() => {
      setState((previous) =>
        previous.isRendering ? previous : { ...previous, isRendering: true },
      );
      void requestDraftRender({ websiteId, pageId }, children, view).then((outcome) => {
        if (!isCurrent) {
          return;
        }
        startTransition(() => {
          setState((previous) =>
            outcome.ok
              ? { node: outcome.node, isRendering: false, errorCode: null }
              : { ...previous, isRendering: false, errorCode: outcome.errorCode },
          );
        });
      });
    }, RENDER_DEBOUNCE_MS);

    return () => {
      isCurrent = false;
      clearTimeout(timeout);
    };
  }, [websiteId, pageId, children, view, isEmpty]);

  return isEmpty ? EMPTY_STATE : state;
}
