import { getBuilderQueries } from '@modules/builder';
import { builderRoutes } from '@modules/builder/client';
import { loadComponentLabels } from '@modules/component-platform';
import { getReleaseQueries } from '@modules/release';
import { RELEASE_ERROR_CODES, deleteUnusedMapAction, releaseRoutes } from '@modules/release/client';

import type { WebsiteAccess } from '@/app/_lib/website-access';

/**
 * Shared cross-module wiring for map list and editor screens: actor edit/publish
 * capabilities, usage readers across draft pages and live releases, and guarded deletion.
 */
export function mapScreen(access: WebsiteAccess, websiteId: string) {
  return {
    builderHref: builderRoutes.pages(websiteId),
    deleteMap: { action: deleteUnusedMapAction, inUseCode: RELEASE_ERROR_CODES.mapInUse },
    canEdit: access.may('page.update'),
    canPublish: access.may('release.publish'),
    usage:
      access.may('page.read') && access.may('release.read')
        ? {
            drafts: (id: string) => getBuilderQueries().listMapUsage.execute(id),
            live: (id: string) => getReleaseQueries().listLiveMapUsage.execute(id),
            labels: loadComponentLabels,
            editorHref: builderRoutes.editor,
            componentHref: builderRoutes.component,
            releasesHref: releaseRoutes.releases,
          }
        : null,
  };
}
