import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';

import { createCanvasDragController } from '../dnd/canvas-drag-controller';
import { useBuilderDispatch, useBuilderSelector, useBuilderStore } from '../state/builder-hooks';
import { selectMode } from '../state/builder-selectors';
import { useBuilderSession } from '../state/builder-session-context';
import { applyDrop } from '../state/editing-thunks';

import { useComponentText } from './use-component-text';

import type { PageNodeId } from '../../application/contracts/editor-model';
import type { DragState, KeyEventLike } from '../dnd/canvas-drag-controller';

export interface CanvasDnd extends DragState {
  beginPaletteDrag(componentType: string): void;
  movePalettePointer(clientX: number, clientY: number): void;
  drop(): void;
  cancel(): void;
  handleGripKeyDown(nodeId: PageNodeId, event: KeyEventLike): void;
  handleGripBlur(nodeId: PageNodeId): void;
}

/**
 * React adapter over the drag controller. The controller reads the tree
 * and dispatches through refs to the latest store, so it never holds a
 * stale copy even if the session store is replaced.
 */
export function useCanvasDnd(containerRef: RefObject<HTMLElement | null>): CanvasDnd {
  const store = useBuilderStore();
  const dispatch = useBuilderDispatch();
  const { catalog } = useBuilderSession();
  const mode = useBuilderSelector(selectMode);
  const text = useComponentText();

  const storeRef = useRef(store);
  const dispatchRef = useRef(dispatch);
  const textRef = useRef(text);
  useEffect(() => {
    storeRef.current = store;
    dispatchRef.current = dispatch;
    textRef.current = text;
  }, [store, dispatch, text]);

  // eslint-disable-next-line react-hooks/refs -- the controller is built once and reads the refs only when an event calls its getters, never during render
  const [controller] = useState(() =>
    createCanvasDragController({
      getContainer: () => containerRef.current,
      getChildren: () => storeRef.current.getState().document.history.present.children,
      isEnabled: () => storeRef.current.getState().ui.canRestructure,
      catalog,
      labelOf: (type) => textRef.current.componentLabel(type),
      onDrop: (session, target) => {
        dispatchRef.current(applyDrop(session, target));
      },
    }),
  );
  const subscribe = useCallback(
    (onChange: () => void) => controller.subscribe(onChange),
    [controller],
  );
  const getSnapshot = useCallback(() => controller.getSnapshot(), [controller]);
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  // Leaving edit mode (preview) cancels any active drag and re-attaches when returning.
  useEffect(() => {
    if (mode === 'preview') {
      controller.cancel();
      return undefined;
    }
    const container = containerRef.current;
    return container === null ? undefined : controller.attach(container);
  }, [controller, containerRef, mode]);

  return {
    ...state,
    beginPaletteDrag: controller.beginPaletteDrag,
    movePalettePointer: controller.movePointer,
    drop: controller.drop,
    cancel: controller.cancel,
    handleGripKeyDown: controller.handleGripKey,
    handleGripBlur: controller.handleGripBlur,
  };
}
