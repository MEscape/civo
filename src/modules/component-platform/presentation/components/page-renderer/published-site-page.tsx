import type { ReactNode } from 'react';

import type {
  RenderableNode,
  RenderContext,
} from '../../../application/contracts/component-platform-constraints';

interface PublishedSitePageProps {
  readonly nodes: readonly RenderableNode[];
  readonly context: RenderContext;
  readonly renderNodes: (nodes: readonly RenderableNode[], context: RenderContext) => ReactNode;
}

/** Where a root-level block stands; only stored navigation can leave the main content. */
function placementOf(node: RenderableNode): 'header' | 'footer' | 'content' {
  const placement = node.type === 'quickLinks' ? node.props['placement'] : undefined;
  return placement === 'header' || placement === 'footer' ? placement : 'content';
}

/** Stored root-level navigation is chrome; the remaining builder composition owns the main landmark. */
export function PublishedSitePage({ nodes, context, renderNodes }: PublishedSitePageProps) {
  const placed = (placement: ReturnType<typeof placementOf>) =>
    renderNodes(
      nodes.filter((node) => placementOf(node) === placement),
      context,
    );
  return (
    <>
      {placed('header')}
      <main id="published-content" tabIndex={-1} className="flex-1">
        {placed('content')}
      </main>
      {placed('footer')}
    </>
  );
}
