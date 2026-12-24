import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { componentsAwaitingDataOf, datasetUsesOf } from '../../domain/models/page-resource-usage';
import { groupPageUses, listAwaiting } from '../services/page-uses';
import { readWebsitePages } from '../services/read-website-pages';

import type { BuilderAccessError } from '../../domain/ports/builder-access.port';
import type { ListPagesDependencies } from '../builder-dependencies';
import type { DatasetUsageView } from '../contracts/resource-usage-views';

/**
 * Which pages use which dataset, and which components still wait for one,
 * for the data sources screen: it tells a dataset that is ready from one that
 * is also on a page, and where a new one could go. The release module reads it
 * too, to refuse deleting a dataset a draft still shows.
 */
export class ListDatasetUsage {
  constructor(private readonly deps: ListPagesDependencies) {}

  execute(
    websiteId: string,
  ): AppResultAsync<DatasetUsageView, BuilderAccessError | InfrastructureAppError> {
    return this.deps.access
      .authorizeWebsite('page.read', websiteId)
      .andThen((scope) => readWebsitePages(this.deps.pages, scope))
      .map(({ pages, isTruncated }) => ({
        byDataset: groupPageUses(pages, (config) => datasetUsesOf(config, this.deps.components)),
        awaiting: listAwaiting(pages, (config) =>
          componentsAwaitingDataOf(config, this.deps.components),
        ),
        isTruncated,
      }));
  }
}
