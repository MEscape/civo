import { useBuilderSelector } from '../../state/builder-hooks';
import { selectCanRestructure } from '../../state/builder-selectors';

import { CanvasDragHandles } from './canvas-drag-handles';
import { CanvasNodeActions } from './canvas-node-actions';
import { DropIndicator } from './drop-indicator';
import { NodeOutline } from './node-outline';

import type { PageNode, PageNodeId, Rect } from '../../../application/contracts/editor-model';
import type { CanvasDnd } from '../../hooks/use-canvas-dnd';

interface CanvasOverlayProps {
  readonly nodes: readonly PageNode[];
  readonly rects: ReadonlyMap<PageNodeId, Rect>;
  readonly selectedNodeId: PageNodeId | null;
  readonly hoveredNodeId: PageNodeId | null;
  readonly dnd: CanvasDnd;
}

/**
 * Renders keyboard handles before the selected node's contextual actions so
 * focusing a handle and selecting its node never inserts focusable buttons
 * ahead of the handle in DOM order (preserving Shift+Tab backward navigation).
 */
export function CanvasOverlay({
  nodes,
  rects,
  selectedNodeId,
  hoveredNodeId,
  dnd,
}: CanvasOverlayProps) {
  const canEditStructure = useBuilderSelector(selectCanRestructure);
  const selectedRect = selectedNodeId === null ? undefined : rects.get(selectedNodeId);
  const hoveredRect =
    hoveredNodeId === null || hoveredNodeId === selectedNodeId
      ? undefined
      : rects.get(hoveredNodeId);

  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {hoveredNodeId !== null && hoveredRect !== undefined && (
        <NodeOutline variant="hover" nodes={nodes} nodeId={hoveredNodeId} rect={hoveredRect} />
      )}
      <CanvasDragHandles
        nodes={nodes}
        rects={rects}
        dnd={dnd}
        canEditStructure={canEditStructure}
      />
      {selectedNodeId !== null && selectedRect !== undefined && (
        <NodeOutline variant="selected" nodes={nodes} nodeId={selectedNodeId} rect={selectedRect}>
          {canEditStructure && <CanvasNodeActions nodeId={selectedNodeId} />}
        </NodeOutline>
      )}
      <DropIndicator rect={dnd.indicator} />
    </div>
  );
}
