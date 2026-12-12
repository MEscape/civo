import type { ComponentLegalRequirementId, RenderableNode } from '@modules/component-platform';

import type { PageNode } from '../../domain/models/page-node';
import type { PageLegalInspector } from '../../domain/ports/page-legal-inspector.port';

/** The platform's legal-requirement collector, as `composition.ts` hands it in. */
export type CollectNodesLegalRequirementsFn = (
  nodes: readonly RenderableNode[],
) => readonly ComponentLegalRequirementId[];

/**
 * Collects legal requirements from a builder page tree through `@modules/component-platform`.
 * `PageNode` satisfies `RenderableNode` structurally, so the tree is passed directly.
 */
export class ComponentPlatformLegalInspector implements PageLegalInspector<ComponentLegalRequirementId> {
  constructor(private readonly collectRequirements: CollectNodesLegalRequirementsFn) {}

  inspect(nodes: readonly PageNode[]): readonly ComponentLegalRequirementId[] {
    return this.collectRequirements(nodes);
  }
}
