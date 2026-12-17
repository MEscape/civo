'use client';

import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

import { clamp } from '@lib/utils';

/** Room kept between a panel and the edge of the window, and between a panel and its anchor. */
const EDGE_PX = 8;
const GAP_PX = 8;

/**
 * Keeps an open panel (`position: fixed`) beside the element it belongs to: below it when there is
 * room, above it when there is more room there, and never across the edge of the window. Writes
 * coordinates directly to the element before paint and again on scroll, resize, or panel size
 * changes. Respects `data-width="anchor"` and `data-align="end"`.
 */
export function useAnchoredPosition(
  isOpen: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  /** The panel's `id`, used to locate the panel and read `data-align` / `data-width`. */
  panelId: string,
): void {
  useLayoutEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const place = () => {
      const anchor = anchorRef.current?.getBoundingClientRect();
      const panel = document.getElementById(panelId);
      if (anchor === undefined || panel === null) {
        return;
      }
      if (panel.dataset['width'] === 'anchor') {
        panel.style.width = `${String(anchor.width)}px`;
      }
      const { width, height } = panel.getBoundingClientRect();
      const roomWidth = document.documentElement.clientWidth;
      const roomHeight = window.innerHeight;
      const below = roomHeight - anchor.bottom - GAP_PX - EDGE_PX;
      const above = anchor.top - GAP_PX - EDGE_PX;
      const fitsBelow = height <= below || below >= above;
      const top = fitsBelow ? anchor.bottom + GAP_PX : anchor.top - GAP_PX - height;
      const left = panel.dataset['align'] === 'end' ? anchor.right - width : anchor.left;

      panel.style.top = `${String(clamp(top, EDGE_PX, Math.max(EDGE_PX, roomHeight - height - EDGE_PX)))}px`;
      panel.style.left = `${String(clamp(left, EDGE_PX, Math.max(EDGE_PX, roomWidth - width - EDGE_PX)))}px`;
    };

    place();

    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    const panel = document.getElementById(panelId);
    if (panel !== null) {
      observer?.observe(panel);
    }
    if (anchorRef.current !== null) {
      observer?.observe(anchorRef.current);
    }

    window.addEventListener('resize', place);
    // Capture: a scrolling list or dialog around the button moves it as well, and its scroll does not bubble.
    document.addEventListener('scroll', place, { capture: true, passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', place, { capture: true });
    };
  }, [isOpen, anchorRef, panelId]);
}
