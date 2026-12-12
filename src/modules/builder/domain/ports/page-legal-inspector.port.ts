import type { PageNode } from '../models/page-node';

/**
 * Inspects a stored page tree for component-declared legal requirements.
 * Generic in the requirement identifier so the builder domain stays free
 * of component-platform types.
 */
export interface PageLegalInspector<TRequirement = string> {
  inspect(nodes: readonly PageNode[]): readonly TRequirement[];
}
