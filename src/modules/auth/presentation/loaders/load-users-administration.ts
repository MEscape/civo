import type { Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { orNotFound } from '@lib/errors/or-not-found';
import { formatSort, nextSort, resolvePageRequest, resolveSort, toPage } from '@lib/pagination';
import type { PageRequest, SortSpec } from '@lib/pagination';
import type { AppResultAsync } from '@lib/result';
import { buildQueryString } from '@lib/utils';

import {
  INVITATION_PAGE_SIZE,
  PLATFORM_ADMIN_ROLE,
  USER_SORT_FIELDS,
} from '../../application/contracts/auth-constraints';
import { userListParamsSchema } from '../schemas/user-admin-schema';

import type { UserSortField } from '../../application/contracts/auth-constraints';
import type {
  ListUsersOptions,
  PlatformUserListing,
  UserListReaders,
} from '../../application/contracts/user-views';

/** What the user lists are sorted by until a link says otherwise. */
const DEFAULT_USER_SORT: SortSpec<UserSortField> = { field: 'name', direction: 'asc' };

/**
 * Where user management is shown: one website, or every website the viewer
 * may manage. Both scopes share one page, one table and one set of controls;
 * the scope only decides what is read and which controls are offered.
 */
export type UsersScope =
  | {
      readonly kind: 'website';
      readonly websiteId: string;
      /** The cross-website user page, where access to other websites is managed. */
      readonly globalUsersHref: string;
    }
  | { readonly kind: 'global'; readonly websiteUsersHref: (websiteId: string) => string };

interface LoadUsersAdministrationInput {
  readonly locale: Locale;
  /** The page address without its query: filters and pages are links back to it. */
  readonly pathname: string;
  readonly scope: UsersScope;
  /** The raw query of the request; parsed here, never trusted. */
  readonly searchParams: Readonly<Record<string, string | string[] | undefined>>;
  readonly queries: UserListReaders;
}

/** One page of people in either scope, shaped alike: every person with their access per website. */
interface People extends PlatformUserListing {
  /** Whether the viewer may change anyone's access; the controls are drawn only for those who may. */
  readonly canManage: boolean;
  /** The website being managed; null across websites. */
  readonly websiteName: string | null;
}

interface WebsitePeople extends People {
  readonly tenantId: string;
  readonly websiteName: string;
}

/** What the address asks for, already bounded. */
interface Filters {
  readonly page: PageRequest;
  readonly invitationPage: PageRequest;
  readonly sort: SortSpec<UserSortField>;
  readonly text: string | null;
  readonly role: ListUsersOptions['role'];
  /** The website filter, across websites only; inside one website the scope is the website. */
  readonly websiteId: string | null;
  /** The invite page just sent an invitation. */
  readonly isInvited: boolean;
}

function parseFilters(
  scope: UsersScope,
  searchParams: LoadUsersAdministrationInput['searchParams'],
): Filters {
  const params = userListParamsSchema.parse(searchParams);
  return {
    page: resolvePageRequest({ page: params.page, pageSize: params.pageSize }),
    invitationPage: resolvePageRequest({
      page: params.invitationsPage,
      pageSize: INVITATION_PAGE_SIZE,
    }),
    sort: resolveSort(params.sort, USER_SORT_FIELDS, DEFAULT_USER_SORT),
    text: params.q === undefined || params.q === '' ? null : params.q,
    role: params.role ?? null,
    websiteId: scope.kind === 'global' && params.website !== undefined ? params.website : null,
    isInvited: params.invited !== undefined,
  };
}

function readWebsitePeople(
  websiteId: string,
  queries: UserListReaders,
  { text, role, sort, page }: Filters,
): AppResultAsync<WebsitePeople> {
  return queries.listUsers
    .execute({ tenantId: websiteId, text, role, sort, page })
    .map((listing) => ({
      users: {
        ...listing.users,
        items: listing.users.items.map(({ roles, ...user }) => ({
          ...user,
          memberships: [{ tenantId: listing.tenantId, roles }],
        })),
      },
      isTruncated: listing.isTruncated,
      selfId: listing.selfId,
      canManage: listing.canManage,
      canManagePlatform: false,
      manageableTenantIds: listing.canManage ? [listing.tenantId] : [],
      tenantId: listing.tenantId,
      websiteName: listing.websiteName,
    }));
}

function readGlobalPeople(
  queries: UserListReaders,
  { text, role, websiteId, sort, page }: Filters,
): AppResultAsync<People> {
  return queries.listPlatformUsers
    .execute({
      text,
      tenantId: websiteId,
      role: role === PLATFORM_ADMIN_ROLE ? null : role,
      onlyPlatformAdmins: role === PLATFORM_ADMIN_ROLE,
      sort,
      page,
    })
    .map((listing) => ({ ...listing, canManage: true, websiteName: null }));
}

/** Whether a search or filter narrows the people. */
function isFiltered({ text, role, websiteId }: Filters): boolean {
  return text !== null || role !== null || websiteId !== null;
}

/** The links between pages and sorts; each keeps the filters and the other list's page. */
function buildLinks(
  pathname: string,
  filters: Filters,
  pages: { readonly people: number; readonly invitations: number },
) {
  const query = (sort: SortSpec<UserSortField>, usersAt: number, invitationsAt: number) =>
    `${pathname}${buildQueryString({
      q: filters.text ?? undefined,
      website: filters.websiteId ?? undefined,
      role: filters.role ?? undefined,
      pageSize: filters.page.pageSize,
      sort: formatSort(sort),
      page: usersAt === 1 ? undefined : usersAt,
      invitationsPage: invitationsAt === 1 ? undefined : invitationsAt,
    })}`;
  const hrefFor = (target: number, sort: SortSpec<UserSortField> = filters.sort) =>
    query(sort, target, pages.invitations);
  return {
    hrefFor,
    invitationsHrefFor: (target: number) => query(filters.sort, pages.people, target),
    /** The first page sorted by `field`, flipping the direction when it is the current one. */
    sortHref: (field: UserSortField) => hrefFor(1, nextSort(filters.sort, field)),
  };
}

async function loadScopedDetails({
  scope,
  queries,
  filters,
  locale,
}: {
  readonly scope: UsersScope;
  readonly queries: UserListReaders;
  readonly filters: Filters;
  readonly locale: Locale;
}) {
  if (scope.kind === 'website') {
    const [people, t] = await Promise.all([
      readWebsitePeople(scope.websiteId, queries, filters),
      getTranslations({ locale, namespace: 'auth' }),
    ]);
    const { tenantId, websiteName, ...listing } = orNotFound(people);
    const openInvitations = listing.canManage
      ? orNotFound(
          await queries.listInvitations.execute(filters.invitationPage, {
            kind: 'website',
            tenantId,
          }),
        )
      : {
          ...toPage([], 0, { page: 1, pageSize: filters.invitationPage.pageSize }),
          isTruncated: false,
        };
    return {
      listing,
      websiteName,
      t,
      openInvitations,
      websites: [{ id: tenantId, name: websiteName }],
      isWebsiteListTruncated: openInvitations.isTruncated,
    };
  }
  const [people, invitations, options, t] = await Promise.all([
    readGlobalPeople(queries, filters),
    queries.listInvitations.execute(filters.invitationPage, {
      kind: 'global',
      ...(filters.websiteId === null ? {} : { tenantId: filters.websiteId }),
    }),
    queries.listManageableWebsites.execute(),
    getTranslations({ locale, namespace: 'auth' }),
  ]);
  const { websiteName, ...listing } = orNotFound(people);
  const openInvitations = orNotFound(invitations);
  const websiteOptions = orNotFound(options);
  return {
    listing,
    websiteName,
    t,
    openInvitations,
    websites: websiteOptions.websites,
    isWebsiteListTruncated: websiteOptions.isTruncated || openInvitations.isTruncated,
  };
}

/**
 * Reads what the user page shows in either scope: the filters from the
 * address, one page of people with their website access, the open invitations,
 * the websites to choose among, and the links between pages. A person who may
 * not see this gets "not found".
 */
export async function loadUsersAdministration({
  locale,
  pathname,
  scope,
  searchParams,
  queries,
}: LoadUsersAdministrationInput) {
  const filters = parseFilters(scope, searchParams);
  const { listing, websiteName, t, openInvitations, websites, isWebsiteListTruncated } =
    await loadScopedDetails({ scope, queries, filters, locale });

  return {
    ...listing,
    ...buildLinks(pathname, filters, {
      people: listing.users.page,
      invitations: openInvitations.page,
    }),
    t,
    websiteName,
    websites,
    /** More websites are managed than one selector or invitation list reads. */
    isWebsiteListTruncated,
    text: filters.text,
    role: filters.role,
    websiteId: filters.websiteId,
    sort: filters.sort,
    pageSize: filters.page.pageSize,
    isInvited: filters.isInvited,
    /** A search or filter narrows the people: an empty page means "no match", not "nobody". */
    isFiltered: isFiltered(filters),
    invitations: openInvitations,
  };
}
