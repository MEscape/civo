import { getBuilderQueries } from '@modules/builder';
import { builderRoutes } from '@modules/builder/client';
import { loadComponentLabels } from '@modules/component-platform';
import { getMapQueries } from '@modules/map';
import { mapRoutes } from '@modules/map/client';
import { getReleaseQueries } from '@modules/release';
import { deleteUnusedDataAction, releaseRoutes } from '@modules/release/client';

import { DEFAULT_PAGE_LIMITS } from '@lib/pagination';

import type { WebsiteAccess } from '@/app/_lib/website-access';

/**
 * Shared cross-module wiring for data-source list and detail screens: actor capabilities,
 * dataset usage readers across drafts/maps/live releases, and guarded deletion.
 * Kept in the app composition root so `@modules/data-sources` avoids module cycles.
 */
export function dataSourceScreen(access: WebsiteAccess) {
  return {
    capabilities: {
      canCreateSource: access.may('datasource.create'),
      canUpdateSource: access.may('datasource.update'),
      canDeleteSource: access.may('datasource.delete'),
      canTestSource: access.may('datasource.test'),
      canCreateDataset: access.may('dataset.create'),
      canUpdateDataset: access.may('dataset.update'),
      canDeleteDataset: access.may('dataset.delete'),
      canMapDataset: access.may('dataset.map'),
    },
    deleteData: deleteUnusedDataAction,
    readers:
      access.may('page.read') && access.may('release.read')
        ? {
            drafts: getBuilderQueries().listDatasetUsage,
            live: getReleaseQueries().listLiveDatasetUsage,
            maps: {
              // One page at max size; truncated lists are treated as incomplete, never unused.
              execute: (websiteId: string) =>
                getMapQueries().listSavedMaps.execute(websiteId, {
                  page: 1,
                  pageSize: DEFAULT_PAGE_LIMITS.maxPageSize,
                }),
            },
            labels: loadComponentLabels,
            editorHref: builderRoutes.editor,
            componentHref: builderRoutes.component,
            releasesHref: releaseRoutes.releases,
            mapHref: mapRoutes.edit,
          }
        : null,
  };
}
