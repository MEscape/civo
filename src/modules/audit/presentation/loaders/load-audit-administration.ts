import type { Locale } from '@i18n';

import { orNotFound } from '@lib/errors/or-not-found';
import { unique } from '@lib/utils';

import { subjectIdsOf } from '../../application/contracts/audit-views';
import { parseAuditParams } from '../schemas/audit-filter-schema';

import { loadAuditEventLabels } from './load-audit-event-labels';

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

export interface LoadAuditAdministrationInput {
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

export interface AuditAdministrationView {
  readonly filter: AuditFilter;
  readonly trail: AuditTrailView | AuditAcrossWebsitesView;
  readonly eventLabels: Readonly<Record<string, string>>;
  readonly names: Readonly<Record<string, string>> | null;
  readonly subjects: AuditSubjects;
  readonly websites?: ReadonlyArray<{ readonly id: string; readonly name: string }> | undefined;
  readonly websiteAuditHref?: ((websiteId: string) => string) | undefined;
}

function memberScopeOf(
  scope: AuditAdministrationScope,
  filter: AuditFilter,
  trail: AuditTrailView | AuditAcrossWebsitesView,
): MemberNamesScope {
  if (scope.kind === 'website') {
    return { kind: 'website', websiteId: scope.websiteId };
  }
  // When narrowed to one website in the global trail, resolve directly against it even if the
  // reader's website allowlist was truncated.
  if (filter.websiteId !== null) {
    return { kind: 'website', websiteId: filter.websiteId };
  }
  if ('reach' in trail) {
    return trail.reach === 'platform'
      ? { kind: 'platform' }
      : { kind: 'websites', websiteIds: trail.websites.map((website) => website.id) };
  }
  return { kind: 'platform' };
}

async function resolveMemberLabels(
  queries: AuditReaders,
  actorIds: readonly string[],
  memberScope: MemberNamesScope,
) {
  if (actorIds.length === 0 || !queries.resolveMemberNames) {
    return null;
  }
  const outcome = await queries.resolveMemberNames(actorIds, memberScope);
  return outcome.isOk() ? outcome.value : null;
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
  const { filter, page } = parseAuditParams(searchParams);

  const trail = await orNotFound<AuditTrailView | AuditAcrossWebsitesView>(
    scope.kind === 'website'
      ? queries.getAuditTrail.execute(scope.websiteId, filter, page)
      : queries.getAuditTrailAcrossWebsites.execute(filter, page),
  );

  const shown = trail.entries.items;
  const entryActors = shown.flatMap((entry) =>
    entry.actorId !== null && entry.actorId.length > 0 ? [entry.actorId] : [],
  );
  const subjectIds = subjectIdsOf(shown);

  // Prioritize actors visible on the current page ahead of filter-dropdown members so capping never
  // turns visible page entries into "Former member".
  const allActorIds = unique([
    ...entryActors,
    ...(subjectIds.get('member') ?? []),
    ...trail.memberIds,
  ]);

  const [resolvedNames, eventLabels, subjects] = await Promise.all([
    resolveMemberLabels(queries, allActorIds, memberScopeOf(scope, filter, trail)),
    loadEventLabels(locale, [...shown, ...trail.types]),
    resolveSubjects === undefined
      ? Promise.resolve<AuditSubjects>({})
      : resolveSubjects(subjectIds),
  ]);

  const names =
    resolvedNames === null
      ? null
      : Object.fromEntries(resolvedNames.names.map((member) => [member.id, member.name]));

  const annotatedTrail =
    resolvedNames?.isTruncated === true && !trail.isMembersTruncated
      ? { ...trail, isMembersTruncated: true }
      : trail;

  return {
    filter,
    trail: annotatedTrail,
    eventLabels,
    names,
    subjects,
    websites: 'websites' in trail ? trail.websites : undefined,
    websiteAuditHref: scope.kind === 'global' ? scope.websiteAuditHref : undefined,
  };
}
