// @ui-plain button editor chrome: keyboard selection and drag grip positioned on the canvas overlay with custom focus visibility and hit area
import { GripVertical } from '@components/icons/icons';

import { useTranslations } from '@i18n/client';

import { cn } from '@lib/utils';

import { flattenNodes } from '../../../application/contracts/editor-model';
import { useComponentText } from '../../hooks/use-component-text';
import { nodeSelected } from '../../state/builder-actions';
import { useBuilderDispatch } from '../../state/builder-hooks';

import type { PageNode, PageNodeId, Rect } from '../../../application/contracts/editor-model';
import type { CanvasDnd } from '../../hooks/use-canvas-dnd';

const HANDLE_OFFSET_PX = 4;

/** Invisible until focused or picked up, so only keyboard users see the grips. */
const HANDLE_BASE = [
  'pointer-events-auto absolute z-15 flex size-5 items-center justify-center rounded-sm border border-transparent bg-transparent p-0 text-copy-muted opacity-0',
  'focus-visible:border-border focus-visible:bg-surface focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
  'aria-pressed:cursor-grabbing aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:opacity-100',
].join(' ');

interface CanvasDragHandlesProps {
  readonly nodes: readonly PageNode[];
  readonly rects: ReadonlyMap<PageNodeId, Rect>;
  readonly dnd: CanvasDnd;
  readonly canEditStructure: boolean;
}

/**
 * A real, focusable handle at the top-left of every node so keyboard users can
 * tab to and select any component on the page. When the actor may restructure
 * the page, Space or Enter also picks the node up for keyboard drag-and-drop.
 */
export function CanvasDragHandles({ nodes, rects, dnd, canEditStructure }: CanvasDragHandlesProps) {
  const t = useTranslations('builder');
  const dispatch = useBuilderDispatch();
  const text = useComponentText();

  return (
    <>
      {flattenNodes(nodes).map(({ node }) => {
        const rect = rects.get(node.id);
        if (rect === undefined) {
          return null;
        }

        const label = text.componentLabel(node.type);
        const isActive = canEditStructure && dnd.isKeyboard && dnd.session?.id === node.id;
        let ariaLabel = t('canvas.handle.select', { label });
        if (canEditStructure) {
          ariaLabel = isActive
            ? t('canvas.handle.moving', { label })
            : t('canvas.handle.move', { label });
        }

        return (
          <button
            key={node.id}
            type="button"
            aria-label={ariaLabel}
            aria-pressed={canEditStructure ? isActive : undefined}
            onFocus={() => {
              dispatch(nodeSelected(node.id));
            }}
            onClick={() => {
              dispatch(nodeSelected(node.id));
            }}
            onKeyDown={
              canEditStructure
                ? (event) => {
                    dnd.handleGripKeyDown(node.id, event);
                  }
                : undefined
            }
            onBlur={
              canEditStructure
                ? () => {
                    dnd.handleGripBlur(node.id);
                  }
                : undefined
            }
            className={cn(HANDLE_BASE, canEditStructure ? 'cursor-grab' : 'cursor-pointer')}
            style={{
              top: rect.top + HANDLE_OFFSET_PX,
              left: rect.left + HANDLE_OFFSET_PX,
            }}
          >
            <GripVertical className="h-3 w-3" aria-hidden="true" />
          </button>
        );
      })}
    </>
  );
}
