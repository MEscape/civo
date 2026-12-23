import { useState } from 'react';
import type { RefObject } from 'react';

import { useTranslations } from '@i18n/client';

import { useCanvasRender } from '../../hooks/use-canvas-render';
import { useCanvasSelection } from '../../hooks/use-canvas-selection';
import { useNodeRects } from '../../hooks/use-node-rects';
import { useRevealLinkedSelection } from '../../hooks/use-reveal-linked-selection';
import { nodeSelected } from '../../state/builder-actions';
import { useBuilderDispatch, useBuilderSelector } from '../../state/builder-hooks';
import {
  selectCanRestructure,
  selectChildren,
  selectSelectedNodeId,
  selectViewport,
} from '../../state/builder-selectors';
import { ErrorMessage } from '../feedback/error-message';

import { CanvasEmptyState } from './canvas-empty-state';
import { CanvasOverlay } from './canvas-overlay';
import { CanvasThemeScope } from './canvas-theme-scope';
import { RenderSkeleton } from './render-skeleton';
import { ViewportFrame } from './viewport-frame';

import type { ThemeStyle } from './canvas-theme-scope';
import type { PageNodeId } from '../../../application/contracts/editor-model';
import type { CanvasDnd } from '../../hooks/use-canvas-dnd';

interface BuilderCanvasProps {
  readonly themeStyle: ThemeStyle;
  readonly containerRef: RefObject<HTMLDivElement | null>;
  readonly dnd: CanvasDnd;
}

/**
 * The rendered content is the platform components' own markup, so the editor reaches every node
 * it marks (`data-civo-node-id`) from here, scoped to this container: nothing can leak into or
 * be affected by the real component styles the overlay sits on top of.
 */
const NODE_CLASSES =
  'relative select-none [&_[data-civo-node-id]]:relative [&_[data-civo-node-id]]:cursor-pointer [&_[data-civo-node-id]]:select-none';

/**
 * The editing canvas. It renders the real server-rendered markup and maps
 * pointer events back to nodes through `data-civo-node-id`; selection
 * outlines, drag handles and the drop indicator live in a sibling overlay
 * so they can never leak into or be affected by the component styles.
 */
export function BuilderCanvas({ themeStyle, containerRef, dnd }: BuilderCanvasProps) {
  const t = useTranslations('builder');
  const dispatch = useBuilderDispatch();
  const nodes = useBuilderSelector(selectChildren);
  const selectedNodeId = useBuilderSelector(selectSelectedNodeId);
  const viewport = useBuilderSelector(selectViewport);
  const canRestructure = useBuilderSelector(selectCanRestructure);
  const [hoveredNodeId, setHoveredNodeId] = useState<PageNodeId | null>(null);

  const { node, isRendering, errorCode } = useCanvasRender(nodes);
  const rects = useNodeRects(containerRef, node);
  useRevealLinkedSelection(containerRef, node, selectedNodeId);
  const selection = useCanvasSelection((id) => dispatch(nodeSelected(id)), setHoveredNodeId);

  return (
    <ViewportFrame viewport={viewport}>
      {errorCode !== null && <ErrorMessage code={errorCode} className="mb-3 text-center" />}
      <div className="relative rounded-token border border-border bg-canvas">
        <div
          ref={containerRef}
          className={NODE_CLASSES}
          // The selection handlers below swallow every click, so links here never leave the editor.
          data-navigation-guard-ignore=""
          {...selection}
        >
          {nodes.length === 0 && <CanvasEmptyState canRestructure={canRestructure} />}
          {nodes.length > 0 && isRendering && node === null && (
            <RenderSkeleton label={t('canvas.rendering')} />
          )}
          {nodes.length > 0 && node !== null && (
            <CanvasThemeScope themeStyle={themeStyle}>{node}</CanvasThemeScope>
          )}
        </div>
        <CanvasOverlay
          nodes={nodes}
          rects={rects}
          selectedNodeId={selectedNodeId}
          hoveredNodeId={hoveredNodeId}
          dnd={dnd}
        />
      </div>
    </ViewportFrame>
  );
}
