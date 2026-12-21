import type { Locale } from '@i18n';

import { orNotFound } from '@lib/errors/or-not-found';
import { normalizeUuid, unique } from '@lib/utils';

import { subjectIdsOf } from '../../application/contracts/audit-views';
import { parseAuditParams } from '../schemas/audit-filter-schema';

import { loadAuditEventLabels } from './load-audit-event-labels';
import { resolveMemberNameMap } from './resolve-member-names';

import type {
  AuditAcrossWebsitesView,
  AuditFilter,
  AuditReaders,
  AuditSubjectIds,
  AuditSubjects,
  AuditTrailView,
  MemberNamesScope,
} from '../../application/contracts/audit-views';

export type AuditAdministrationScope =
  | { readonly kind: 'website'; readonly websiteId: string }
  | {
      readonly kind: 'global';
      readonly websiteAuditHref?: ((websiteId: string) => string) | undefined;
    };

/**
 * Names the things the shown entries refer to (pages, data, bookings), as far as the reader may
 * see them. Supplied by the route, which may reach the modules that own those things; audit may not.
 */
export type ResolveAuditSubjects = (ids: AuditSubjectIds) => Promise<AuditSubjects>;

interface LoadAuditAdministrationInput {
  readonly locale: Locale;
  readonly scope: AuditAdministrationScope;
  readonly searchParams: Readonly<Record<string, string | string[] | undefined>>;
  readonly queries: AuditReaders;
  /** Absent in the platform-wide trail, where what an entry names is shown by id. */
  readonly resolveSubjects?: ResolveAuditSubjects | undefined;
  readonly loadEventLabels?: (
    locale: Locale,
    entries: ReadonlyArray<{ readonly type: string }>,
  ) => Promise<Readonly<Record<string, string>>>;
}

interface AuditAdministrationView {
  readonly filter: AuditFilter;
  readonly trail: AuditTrailView | AuditAcrossWebsitesView;
  readonly eventLabels: Readonly<Record<string, string>>;
  readonly names: Readonly<Record<string, string>> | null;
  readonly subjects: AuditSubjects;
  readonly websites?: ReadonlyArray<{ readonly id: string; readonly name: string }> | undefined;
  readonly websiteAuditHref?: ((websiteId: string) => string) | undefined;
}

function globalMemberScopeOf(
  filter: AuditFilter,
  trail: AuditAcrossWebsitesView,
): MemberNamesScope {
  // When narrowed to one website in the global trail, resolve directly against it even if the
  // reader's website allowlist was truncated.
  if (filter.websiteId !== null) {
    return { kind: 'website', websiteId: filter.websiteId };
  }
  if (trail.reach === 'platform') {
    return { kind: 'platform' };
  }
  return { kind: 'websites', websiteIds: trail.websites.map((website) => website.id) };
}

async function loadScopedTrail({
  queries,
  scope,
  filter,
  page,
}: {
  readonly queries: AuditReaders;
  readonly scope: AuditAdministrationScope;
  readonly filter: AuditFilter;
  readonly page: ReturnType<typeof parseAuditParams>['page'];
}): Promise<{
  readonly trail: AuditTrailView | AuditAcrossWebsitesView;
  readonly memberScope: MemberNamesScope;
  readonly websites?: ReadonlyArray<{ readonly id: string; readonly name: string }> | undefined;
}> {
  if (scope.kind === 'website') {
    const canonicalWebsiteId = normalizeUuid(scope.websiteId) ?? scope.websiteId;
    const trail = await orNotFound(queries.getAuditTrail.execute(canonicalWebsiteId, filter, page));
    return { trail, memberScope: { kind: 'website', websiteId: canonicalWebsiteId } };
  }

  const trail = await orNotFound(queries.getAuditTrailAcrossWebsites.execute(filter, page));
  return { trail, memberScope: globalMemberScopeOf(filter, trail), websites: trail.websites };
}

/**
 * Prioritize visible page actors and the applied member filter ahead of dropdown members so
 * capping never turns visible entries or an active filtered member into "Former member".
 */
function prioritizedActorIds({
  trail,
  subjectIds,
  filter,
}: {
  readonly trail: AuditTrailView;
  readonly subjectIds: AuditSubjectIds;
  readonly filter: AuditFilter;
}): readonly string[] {
  const entryActors = trail.entries.items.flatMap((entry) =>
    entry.actorId === null ? [] : [entry.actorId],
  );
  const filteredMember = filter.actor?.kind === 'member' ? [filter.actor.id] : [];
  return unique([
    ...entryActors,
    ...filteredMember,
    ...(subjectIds.get('member') ?? []),
    ...trail.memberIds,
  ]);
}

/**
 * Loads everything the audit administration screen displays in either scope:
 * the filtered trail page, event facet counts, member names, subject names, and website options.
 * A user without read permission receives a 404.
 */
export async function loadAuditAdministration({
  locale,
  loadEventLabels = loadAuditEventLabels,
  scope,
  searchParams,
  queries,
  resolveSubjects,
}: LoadAuditAdministrationInput): Promise<AuditAdministrationView> {
  const { filter, page } = parseAuditParams(searchParams, {
    allowWebsiteFilter: scope.kind === 'global',
  });
  const { trail, memberScope, websites } = await loadScopedTrail({ queries, scope, filter, page });

  const shown = trail.entries.items;
  const subjectIds = subjectIdsOf(shown);
  const allActorIds = prioritizedActorIds({ trail, subjectIds, filter });
  const labelSources = [
    ...shown,
    ...trail.types,
    ...(filter.type === null ? [] : [{ type: filter.type }]),
  ];

  const [resolvedNames, eventLabels, subjects] = await Promise.all([
    resolveMemberNameMap(queries.resolveMemberNames, allActorIds, memberScope),
    loadEventLabels(locale, labelSources),
    resolveSubjects ? resolveSubjects(subjectIds) : Promise.resolve<AuditSubjects>({}),
  ]);

  const annotatedTrail =
    resolvedNames?.isTruncated === true && !trail.isMembersTruncated
      ? { ...trail, isMembersTruncated: true }
      : trail;

  return {
    filter,
    trail: annotatedTrail,
    eventLabels,
    names: resolvedNames?.names ?? null,
    subjects,
    websites,
    websiteAuditHref: scope.kind === 'global' ? scope.websiteAuditHref : undefined,
  };
}
