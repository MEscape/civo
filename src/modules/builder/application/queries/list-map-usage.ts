import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { mapsAwaitingChoiceOf, savedMapUsesOf } from '../../domain/models/page-dataset-usage';
import { groupPageUses } from '../services/group-page-uses';
import { readWebsitePages } from '../services/read-website-pages';

import type { BuilderAccessError } from '../../domain/ports/builder-access.port';
import type { ListPagesDependencies } from '../builder-dependencies';
import type { MapAwaitingView, MapUsageView } from '../contracts/map-usage-views';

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
      .andThen((scope) =>
        readWebsitePages(this.deps.pages, {
          websiteId: scope.websiteId,
          tenantId: scope.tenantId,
        }),
      )
      .map(({ pages, isTruncated }) => {
        const byMap = groupPageUses(pages, (config) =>
          savedMapUsesOf(config, this.deps.components).map(({ mapId, nodeId, type }) => ({
            key: mapId,
            nodeId,
            type,
          })),
        );
        const awaiting: MapAwaitingView[] = pages.flatMap((page) =>
          page.config === null
            ? []
            : mapsAwaitingChoiceOf(page.config, this.deps.components).map(({ nodeId, type }) => ({
                pageId: page.id,
                title: page.title,
                nodeId,
                type,
              })),
        );
        return { byMap, awaiting, isTruncated };
      });
  }
}
