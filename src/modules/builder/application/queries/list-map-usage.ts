import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { mapsAwaitingChoiceOf, savedMapUsesOf } from '../../domain/models/page-resource-usage';
import { groupPageUses, listAwaiting } from '../services/page-uses';
import { readWebsitePages } from '../services/read-website-pages';

import type { BuilderAccessError } from '../../domain/ports/builder-access.port';
import type { ListPagesDependencies } from '../builder-dependencies';
import type { MapUsageView } from '../contracts/resource-usage-views';

/**
 * Which saved pages place which saved map, and which map components still wait for one, for the
 * maps screen: it tells a map that is ready from one a page already shows, links each component,
 * points a new map at the block waiting for it, and says why a map cannot be deleted before anyone
 * tries. The release module still guards the deletion itself, against drafts and the live release.
 */
export class ListMapUsage {
  constructor(private readonly deps: ListPagesDependencies) {}

  execute(
    websiteId: string,
  ): AppResultAsync<MapUsageView, BuilderAccessError | InfrastructureAppError> {
    return this.deps.access
      .authorizeWebsite('page.read', websiteId)
      .andThen((scope) => readWebsitePages(this.deps.pages, scope))
      .map(({ pages, isTruncated }) => ({
        byMap: groupPageUses(pages, (config) => savedMapUsesOf(config, this.deps.components)),
        awaiting: listAwaiting(pages, (config) =>
          mapsAwaitingChoiceOf(config, this.deps.components),
        ),
        isTruncated,
      }));
  }
}
