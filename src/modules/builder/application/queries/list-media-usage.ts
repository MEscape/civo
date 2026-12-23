import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { mediaUsesOf } from '../../domain/models/page-media-usage';
import { groupPageUses } from '../services/group-page-uses';
import { readWebsitePages } from '../services/read-website-pages';

import type { BuilderAccessError } from '../../domain/ports/builder-access.port';
import type { ListPagesDependencies } from '../builder-dependencies';
import type { MediaUsageView } from '../contracts/media-usage-views';

/**
 * Which saved pages show which uploaded file, for the media screen: it says where a file is used
 * before anyone tries to delete it, with a way to each component. The media module still guards
 * the deletion itself, against drafts and every release.
 */
export class ListMediaUsage {
  constructor(private readonly deps: ListPagesDependencies) {}

  execute(
    websiteId: string,
  ): AppResultAsync<MediaUsageView, BuilderAccessError | InfrastructureAppError> {
    return this.deps.access
      .authorizeWebsite('page.read', websiteId)
      .andThen((scope) =>
        readWebsitePages(this.deps.pages, {
          websiteId: scope.websiteId,
          tenantId: scope.tenantId,
        }),
      )
      .map(({ pages, isTruncated }) => ({
        byAsset: groupPageUses(pages, (config) =>
          mediaUsesOf(config, this.deps.components).map(({ assetId, nodeId, type }) => ({
            key: assetId,
            nodeId,
            type,
          })),
        ),
        isTruncated,
      }));
  }
}
