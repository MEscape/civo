import { getBuilderQueries } from '@modules/builder';
import { builderRoutes } from '@modules/builder/client';
import { loadComponentLabels } from '@modules/component-platform';

import type { WebsiteAccess } from '@/app/_lib/website-access';

/**
 * Shared cross-module wiring for the media library: upload/delete capabilities and
 * builder usage lookup so deletions warn where a file is referenced without introducing
 * a circular dependency between `@modules/media` and `@modules/builder`.
 */
export function mediaScreen(access: WebsiteAccess) {
  return {
    mayUpload: access.may('media.upload'),
    mayDelete: access.may('media.delete'),
    usage:
      access.may('media.delete') && access.may('page.read')
        ? {
            drafts: (websiteId: string) => getBuilderQueries().listMediaUsage.execute(websiteId),
            labels: loadComponentLabels,
            componentHref: builderRoutes.component,
          }
        : null,
  };
}
