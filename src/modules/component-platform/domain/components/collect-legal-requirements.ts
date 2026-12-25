import type { ComponentRegistry } from './component-registry';
import type { ComponentLegalRequirementId } from '../models/component-legal';
import type { RenderableNode } from '../models/renderable-node';

/**
 * Traverses a rendered/page node tree, parses each registered node's props through
 * its component definition, evaluates static + prop-aware legal capabilities,
 * and returns a deduplicated sorted list. Unregistered types contribute nothing.
 */
export function collectNodesLegalRequirements(
  nodes: readonly RenderableNode[],
  registry: ComponentRegistry,
): readonly ComponentLegalRequirementId[] {
  const found = new Set<ComponentLegalRequirementId>();

  const visit = (node: RenderableNode): void => {
    // Hidden nodes (and their subtrees) are omitted on published pages and must not trigger statutory disclosures.
    if (node.props['visible'] === false) {
      return;
    }
    const definition = registry.find(node.type);
    if (definition !== undefined) {
      const parsed = definition.parseProps(node.props);
      for (const req of definition.resolveLegalRequirements(parsed)) {
        found.add(req);
      }
    }
    if (node.children !== undefined) {
      for (const child of node.children) {
        visit(child);
      }
    }
  };

  for (const node of nodes) {
    visit(node);
  }

  return Array.from(found).sort();
}
