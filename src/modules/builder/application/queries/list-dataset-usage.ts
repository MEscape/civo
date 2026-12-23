import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { componentsAwaitingDataOf, datasetUsesOf } from '../../domain/models/page-dataset-usage';
import { groupPageUses } from '../services/group-page-uses';
import { readWebsitePages } from '../services/read-website-pages';

import type { BuilderAccessError } from '../../domain/ports/builder-access.port';
import type { ListPagesDependencies } from '../builder-dependencies';
import type { ComponentAwaitingDataView, DatasetUsageView } from '../contracts/dataset-usage-views';

/**
 * Which pages use which dataset, and which components still wait for one,
 * for the data sources screen: it tells a dataset that is ready from one that
 * is also on a page, and where a new one could go. Reads the website's
 * pages in the tenant-scoped slices the page list uses, up to the release
 * bound; a website past it is answered from its first pages and says so
 * (`isTruncated`), so the screen can warn instead of presenting it as complete.
 */
export class ListDatasetUsage {
  constructor(private readonly deps: ListPagesDependencies) {}

  execute(
    websiteId: string,
  ): AppResultAsync<DatasetUsageView, BuilderAccessError | InfrastructureAppError> {
    return this.deps.access
      .authorizeWebsite('page.read', websiteId)
      .andThen((scope) =>
        readWebsitePages(this.deps.pages, {
          websiteId: scope.websiteId,
          tenantId: scope.tenantId,
        }),
      )
      .map(({ pages, isTruncated }) => {
        const byDataset = groupPageUses(pages, (config) =>
          datasetUsesOf(config, this.deps.components).map(({ datasetId, nodeId, type }) => ({
            key: datasetId,
            nodeId,
            type,
          })),
        );
        const awaiting: ComponentAwaitingDataView[] = pages.flatMap((page) =>
          page.config === null
            ? []
            : componentsAwaitingDataOf(page.config, this.deps.components).map((component) => ({
                pageId: page.id,
                title: page.title,
                ...component,
              })),
        );
        return { byDataset, awaiting, isTruncated };
      });
  }
}
