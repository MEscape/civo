import { groupBy } from '@lib/utils';

import type { PageListItem } from '../../domain/models/page';
import type { PageConfig } from '../../domain/models/page-config';
import type { ComponentReference, ResourceUse } from '../../domain/models/page-resource-usage';
import type { PageUseView, PageUsesByResource } from '../contracts/resource-usage-views';

/**
 * Groups the uses found on each page by the resource used (a dataset, saved map or uploaded file),
 * with one entry per page naming all its components. A page that cannot be read contributes
 * nothing; `readWebsitePages` marks the answer as incomplete then. Built in Maps, so a stored id
 * that names an `Object.prototype` member never collides.
 */
export function groupPageUses(
  pages: readonly PageListItem[],
  usesOf: (config: PageConfig) => readonly ResourceUse[],
): PageUsesByResource {
  const byResource = new Map<string, PageUseView[]>();

  for (const page of pages) {
    const uses = page.config === null ? [] : usesOf(page.config);
    for (const [resourceId, onPage] of groupBy(uses, (use) => use.resourceId)) {
      const entries = byResource.get(resourceId) ?? [];
      entries.push({
        pageId: page.id,
        title: page.title,
        components: onPage.map(({ nodeId, type }) => ({ nodeId, type })),
      });
      byResource.set(resourceId, entries);
    }
  }

  return Object.fromEntries(byResource);
}

/** The components of every page that still wait for a resource, in page order. */
export function listAwaiting<T extends ComponentReference>(
  pages: readonly PageListItem[],
  awaitingOf: (config: PageConfig) => readonly T[],
): ReadonlyArray<T & { readonly pageId: string; readonly title: string }> {
  return pages.flatMap((page) =>
    page.config === null
      ? []
      : awaitingOf(page.config).map((component) => ({
          ...component,
          pageId: page.id,
          title: page.title,
        })),
  );
}
