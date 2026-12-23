import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

import { useSearchParams } from 'next/navigation';

import { NODE_ID_ATTRIBUTE } from '../dom/node-dom';

import type { PageNodeId } from '../../application/contracts/editor-model';

/** How long the canvas may still grow (charts, maps, images loading) while the link's component is kept in view. */
const SETTLE_MS = 2000;

/**
 * Places the component an editor link asks for (`?select=`) in view once
 * the canvas has drawn it, once per link: later selections are the editor's
 * own. Content that loads afterwards (data, maps) pushes it away, so while the
 * canvas settles it is brought back, until the visitor scrolls themselves.
 * Keyed on the link, not on mounting: a left editor stays mounted while
 * hidden (Activity), so what was revealed is forgotten when it hides.
 */
export function useRevealLinkedSelection(
  containerRef: RefObject<HTMLDivElement | null>,
  rendered: unknown,
  selectedNodeId: PageNodeId | null,
): void {
  const requested = useSearchParams().get('select');
  const revealed = useRef<string | null>(null);

  // Runs its cleanup when Activity hides the editor, so the next link reveals again.
  useEffect(
    () => () => {
      revealed.current = null;
    },
    [],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (container === null || rendered === null || requested === null) {
      return undefined;
    }
    if (requested === revealed.current || selectedNodeId !== requested) {
      return undefined;
    }

    const selector = `[${NODE_ID_ATTRIBUTE}="${CSS.escape(requested)}"]`;
    const initialTarget = container.querySelector(selector);
    if (initialTarget === null) {
      return undefined;
    }
    revealed.current = requested;

    // Placed, not animated: the editor opens with the component already in view.
    const reveal = () => {
      container.querySelector(selector)?.scrollIntoView({ block: 'center' });
    };
    reveal();

    const settling = new ResizeObserver(reveal);
    settling.observe(container);
    const stop = () => {
      settling.disconnect();
    };
    const timeout = window.setTimeout(stop, SETTLE_MS);
    // The visitor's own scrolling wins over keeping the component in view.
    window.addEventListener('wheel', stop, { once: true, passive: true });
    window.addEventListener('touchstart', stop, { once: true, passive: true });
    window.addEventListener('keydown', stop, { once: true });
    return () => {
      stop();
      window.clearTimeout(timeout);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', stop);
    };
  }, [containerRef, rendered, requested, selectedNodeId]);
}
