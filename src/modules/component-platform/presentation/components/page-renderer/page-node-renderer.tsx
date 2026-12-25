import type { ReactNode } from 'react';

import { sectionDensityClass } from '@components/layout/layout-primitives';
import type { SectionDensity } from '@components/layout/layout-primitives';

import { cn } from '@lib/utils';

import { ComponentErrorBoundary } from './component-error-boundary';
import { ComponentErrorFallback } from './component-error-fallback';
import { findImplementation } from './component-implementations';
import { densitiesFor } from './page-rhythm';
import { UnknownComponent } from './unknown-component';

import type { RenderServices } from './component-implementation';
import type {
  RenderContext,
  RenderableNode,
} from '../../../application/contracts/component-platform-constraints';

/** A block without content renders nothing; on the canvas it keeps an outline, so it can still be selected. */
const EMPTY_NODE = 'empty:min-h-16 empty:border empty:border-dashed empty:border-border-strong';

interface PageNodeRendererProps {
  readonly node: RenderableNode;
  readonly context: RenderContext;
  readonly services: RenderServices;
  /** How much vertical room the node's sections take; set by `nodeDensities` for its sibling list. */
  readonly density: SectionDensity;
}

function isHidden(node: RenderableNode): boolean {
  return node.props['visible'] === false;
}

/** Whether a published page would show this node at all. The canvas rhythm follows the same rule. */
function isShown(node: RenderableNode): boolean {
  return !isHidden(node) && findImplementation(node.type) !== undefined;
}

/**
 * One density per node of a sibling list (a page, or the children of a
 * section). Nodes a published page would drop are skipped, so the canvas and
 * the published page space their blocks the same way.
 */
function nodeDensities(nodes: readonly RenderableNode[]): SectionDensity[] {
  return densitiesFor(nodes.map((node) => (isShown(node) ? node.type : null)));
}

/** Renders sibling nodes: a page's own blocks, or the children of a section. */
export function renderNodeList(
  nodes: readonly RenderableNode[],
  context: RenderContext,
  services: RenderServices,
): ReactNode {
  const densities = nodeDensities(nodes);

  return nodes.map((node, index) => (
    <PageNodeRenderer
      key={node.id}
      node={node}
      context={context}
      services={services}
      density={densities[index] ?? 'default'}
    />
  ));
}

/**
 * The node's own content, never behind Suspense. A streamed block arrives as
 * a hidden segment that only an inline script reveals, so a visitor without
 * JavaScript would never see it; the canvas also measures nodes by their
 * rendered DOM, which a suspended node does not have.
 */
function renderContent(
  node: RenderableNode,
  context: RenderContext,
  services: RenderServices,
): ReactNode {
  const implementation = findImplementation(node.type);
  if (implementation === undefined) {
    return <UnknownComponent type={node.type} />;
  }

  return implementation.render({
    rawProps: node.props,
    context,
    children: renderNodeList(node.children ?? [], context, services),
    ...services,
  });
}

/**
 * Renders one node: resolves its component, isolates its failures, and on
 * the canvas marks it for the builder's hit testing.
 *
 * A node with `visible: false` is dropped from a published page. On the
 * canvas it stays, dimmed, so the editor can switch it back on. A stale
 * node (an unregistered type) is invisible to visitors: it simply is not
 * there.
 *
 * Density is a CSS variable that the sections inside read through
 * `py-section`. On the canvas it rides on the wrapper that already exists;
 * on a published page a wrapper is added only when the density is not the
 * default, so most blocks add no DOM.
 */
function PageNodeRenderer({ node, context, services, density }: PageNodeRendererProps) {
  const isDraft = context.mode === 'draft';
  if (!isDraft && !isShown(node)) {
    return null;
  }

  const densityClass = sectionDensityClass(density);
  const guarded = (
    <ComponentErrorBoundary
      fallback={<ComponentErrorFallback componentType={isDraft ? node.type : null} />}
    >
      {renderContent(node, context, services)}
    </ComponentErrorBoundary>
  );
  if (!isDraft) {
    return densityClass === '' ? guarded : <div className={densityClass}>{guarded}</div>;
  }

  return (
    <div
      data-civo-node-id={node.id}
      data-civo-node-type={node.type}
      // Dimmed and out of reach of pointer, keyboard and assistive technology alike.
      inert={isHidden(node)}
      className={cn(EMPTY_NODE, isHidden(node) && 'opacity-35', densityClass)}
    >
      {guarded}
    </div>
  );
}
