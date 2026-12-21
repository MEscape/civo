import type {
  AuditSubjectIds,
  AuditSubjectKind,
  AuditSubjects,
  AuditSubjectView,
  ResolveAuditSubjects,
} from '@modules/audit';
import { getBookingQueries } from '@modules/booking';
import { bookingRoutes } from '@modules/booking/client';
import { getBuilderQueries } from '@modules/builder';
import { builderRoutes } from '@modules/builder/client';
import { getDataSourceQueries } from '@modules/data-sources';
import { dataSourceRoutes } from '@modules/data-sources/client';
import { getMapQueries } from '@modules/map';
import { mapRoutes } from '@modules/map/client';
import { releaseRoutes } from '@modules/release/client';

import { orNull } from '@lib/errors/or-null';
import { DEFAULT_PAGE_LIMITS } from '@lib/pagination';
import { normalizeUuid } from '@lib/utils';

import type { WebsiteAccess } from './website-access';

type SubjectViews = Readonly<Record<string, AuditSubjectView>>;
type FoundSubjects = Partial<Record<AuditSubjectKind, SubjectViews>>;

interface NamedThing {
  readonly id: string;
  readonly name: string;
}

interface Lookup {
  readonly websiteId: string;
  readonly ids: (kind: AuditSubjectKind) => readonly string[];
}

/** A subject without its own display name (a booking, a release): linked to its list. */
function unnamed(ids: readonly string[], href: string): SubjectViews {
  return Object.fromEntries(
    ids.map((id): [string, AuditSubjectView] => [id, { state: 'found', name: null, href }]),
  );
}

/** Resolves one id into named, gone (only when the full set was read), or unnamed. */
function viewOf(
  name: string | undefined,
  { isComplete, href }: { readonly isComplete: boolean; readonly href: string },
): AuditSubjectView {
  if (name !== undefined) {
    return { state: 'found', name, href };
  }
  // A truncated list proves nothing, so a missing id is shown unnamed rather than gone.
  return isComplete ? { state: 'gone' } : { state: 'found', name: null, href: null };
}

/** Maps requested ids against resolved names; returns empty when the lookup was skipped or failed. */
function named(
  ids: readonly string[],
  found: readonly NamedThing[] | null | undefined,
  options: { readonly isComplete: boolean; readonly hrefOf: (id: string) => string },
): SubjectViews {
  if (found === null || found === undefined) {
    return {};
  }
  const names = new Map(found.map(({ id, name }) => [id, name]));
  return Object.fromEntries(
    ids.map((id): [string, AuditSubjectView] => [
      id,
      viewOf(names.get(id), { isComplete: options.isComplete, href: options.hrefOf(id) }),
    ]),
  );
}

async function resolvePagesAndMaps({ websiteId, ids }: Lookup): Promise<FoundSubjects> {
  const pageIds = ids('page');
  const mapIds = ids('map');
  const [pages, maps] = await Promise.all([
    pageIds.length === 0
      ? null
      : orNull(getBuilderQueries().resolvePageTitles.execute(websiteId, pageIds)),
    mapIds.length === 0
      ? null
      : orNull(
          getMapQueries().listSavedMaps.execute(websiteId, {
            page: 1,
            pageSize: DEFAULT_PAGE_LIMITS.maxPageSize,
          }),
        ),
  ]);

  return {
    page: named(
      pageIds,
      pages?.map(({ id, title }) => ({ id, name: title })),
      { isComplete: true, hrefOf: (id) => builderRoutes.editor(websiteId, id) },
    ),
    map: named(mapIds, maps?.items, {
      isComplete: maps !== null && maps.total <= maps.items.length,
      hrefOf: (id) => mapRoutes.edit(websiteId, id),
    }),
  };
}

async function resolveSourcesAndDatasets({ websiteId, ids }: Lookup): Promise<FoundSubjects> {
  const dataSourceIds = ids('dataSource');
  const datasetIds = ids('dataset');
  const data =
    dataSourceIds.length === 0 && datasetIds.length === 0
      ? null
      : await orNull(
          getDataSourceQueries().resolveDataNames.execute(websiteId, { dataSourceIds, datasetIds }),
        );
  const isComplete = data !== null && !data.isTruncated;

  return {
    dataSource: named(dataSourceIds, data?.dataSources, {
      isComplete,
      hrefOf: (id) => dataSourceRoutes.source(websiteId, id),
    }),
    dataset: named(datasetIds, data?.datasets, {
      isComplete,
      hrefOf: () => dataSourceRoutes.sources(websiteId),
    }),
  };
}

async function resolveBookingSubjects({ websiteId, ids }: Lookup): Promise<FoundSubjects> {
  const locationIds = ids('location');
  const serviceIds = ids('service');
  const resourceIds = ids('resource');
  const hasNamedBookingRefs =
    locationIds.length > 0 || serviceIds.length > 0 || resourceIds.length > 0;
  const names = hasNamedBookingRefs
    ? await orNull(getBookingQueries().getBookingNames.execute({ websiteId }))
    : null;

  return {
    location: named(locationIds, names?.locations, {
      isComplete: true,
      hrefOf: (id) => bookingRoutes.location(websiteId, id),
    }),
    service: named(serviceIds, names?.services, {
      isComplete: names !== null && !names.isServicesTruncated,
      hrefOf: () => bookingRoutes.services(websiteId),
    }),
    resource: named(resourceIds, names?.resources, {
      isComplete: true,
      hrefOf: () => bookingRoutes.resources(websiteId),
    }),
    booking: unnamed(ids('booking'), bookingRoutes.bookingList(websiteId)),
  };
}

function resolveReleaseSubjects({ websiteId, ids }: Lookup): FoundSubjects {
  return {
    release: unnamed(ids('release'), releaseRoutes.releases(websiteId)),
    migration: unnamed(ids('migration'), releaseRoutes.releases(websiteId)),
  };
}

/**
 * Resolves display names and links for audit trail subjects within one website.
 * Each subject kind is queried only when the reader holds read permission for that area,
 * keeping audit decoupled from domain modules while respecting visibility boundaries.
 */
export function auditSubjectResolver(
  websiteId: string,
  access: WebsiteAccess,
): ResolveAuditSubjects {
  const canonicalWebsiteId = normalizeUuid(websiteId) ?? websiteId;
  return async (subjectIds: AuditSubjectIds): Promise<AuditSubjects> => {
    const lookup: Lookup = {
      websiteId: canonicalWebsiteId,
      ids: (kind) => subjectIds.get(kind) ?? [],
    };
    const [pagesAndMaps, data, booking] = await Promise.all([
      access.may('page.read') ? resolvePagesAndMaps(lookup) : {},
      access.may('datasource.read') ? resolveSourcesAndDatasets(lookup) : {},
      access.may('booking.read') ? resolveBookingSubjects(lookup) : {},
    ]);
    const releases = access.may('release.read') ? resolveReleaseSubjects(lookup) : {};

    return { ...pagesAndMaps, ...data, ...releases, ...booking };
  };
}
