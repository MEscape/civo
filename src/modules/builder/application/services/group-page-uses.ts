import type { PageListItem } from '../../domain/models/page';
import type { PageConfig } from '../../domain/models/page-config';

interface ComponentUse {
  readonly key: string;
  readonly nodeId: string;
  readonly type: string;
}

export interface PageComponentUseView {
  readonly pageId: string;
  readonly title: string;
  readonly components: ReadonlyArray<{ readonly nodeId: string; readonly type: string }>;
}

/**
 * Groups component uses extracted from a list of pages by their target resource id (dataset,
 * saved map, or media asset), keeping one entry per page with all matching components on it.
 * Uses a Map internally so stored prop values matching Object.prototype keys never collide.
 */
export function groupPageUses(
  pages: readonly PageListItem[],
  extract: (config: PageConfig) => readonly ComponentUse[],
): Readonly<Record<string, readonly PageComponentUseView[]>> {
  const byResource = new Map<string, PageComponentUseView[]>();

  for (const page of pages) {
    if (page.config === null) {
      continue;
    }
    const onPage = new Map<string, Array<{ nodeId: string; type: string }>>();
    for (const use of extract(page.config)) {
      const components = onPage.get(use.key) ?? [];
      components.push({ nodeId: use.nodeId, type: use.type });
      onPage.set(use.key, components);
    }
    for (const [resourceId, components] of onPage) {
      const entries = byResource.get(resourceId) ?? [];
      entries.push({ pageId: page.id, title: page.title, components });
      byResource.set(resourceId, entries);
    }
  }

  return Object.fromEntries(byResource);
}
