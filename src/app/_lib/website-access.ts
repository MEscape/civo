import { cache } from 'react';

import { notFound } from 'next/navigation';

import { actorHasPermission, getAuthQueries, isAuthEnabled, PERMISSIONS } from '@modules/auth';
import type { Permission } from '@modules/auth';
import { authRoutes } from '@modules/auth/client';
import { bookingRoutes } from '@modules/booking/client';
import { builderRoutes } from '@modules/builder/client';
import { dataSourceRoutes } from '@modules/data-sources/client';
import { legalRoutes } from '@modules/legal/client';
import { mapRoutes } from '@modules/map/client';
import { mediaRoutes } from '@modules/media/client';
import { releaseRoutes } from '@modules/release/client';
import { websiteRoutes } from '@modules/website/client';

import { redirect } from '@i18n';

import { getLocale } from '@i18n/server';

import { escalate } from '@lib/errors/escalate';
import { normalizeUuid } from '@lib/utils';

/**
 * Website sections in display order. An actor sees a section when they hold
 * any one of its permissions (and for `users`, only while authentication is enabled).
 */
const SECTION_LIST = [
  {
    key: 'overview',
    permissions: ['website.read'],
    href: websiteRoutes.detail,
    label: 'nav.overview',
    isAdministration: false,
  },
  {
    key: 'builder',
    permissions: ['page.create', 'page.update'],
    href: builderRoutes.pages,
    label: 'nav.builder',
    isAdministration: false,
  },
  {
    key: 'bookings',
    permissions: ['booking.read', 'booking.read.own'],
    href: bookingRoutes.admin,
    label: 'nav.bookings',
    isAdministration: false,
  },
  {
    key: 'releases',
    permissions: ['release.read', 'release.publish'],
    href: releaseRoutes.releases,
    label: 'nav.releases',
    isAdministration: false,
  },
  {
    key: 'media',
    permissions: ['media.read'],
    href: mediaRoutes.library,
    label: 'nav.media',
    isAdministration: false,
  },
  {
    key: 'maps',
    permissions: ['page.read', 'page.update'],
    href: mapRoutes.list,
    label: 'nav.maps',
    isAdministration: false,
  },
  {
    key: 'data',
    permissions: [
      'datasource.read',
      'datasource.create',
      'datasource.update',
      'datasource.delete',
      'datasource.test',
      'dataset.create',
      'dataset.update',
      'dataset.delete',
      'dataset.map',
    ],
    href: dataSourceRoutes.sources,
    label: 'nav.data',
    isAdministration: false,
  },
  {
    key: 'settings',
    permissions: ['website.update', 'theme.update'],
    href: websiteRoutes.settings,
    label: 'nav.settings',
    isAdministration: true,
  },
  {
    key: 'legal',
    permissions: ['website.read', 'website.update'],
    href: legalRoutes.admin,
    label: 'nav.legal',
    isAdministration: true,
  },
  {
    key: 'users',
    permissions: ['user.read'],
    href: websiteRoutes.users,
    label: 'nav.users',
    isAdministration: true,
  },
  {
    key: 'audit',
    permissions: ['audit.read'],
    href: websiteRoutes.audit,
    label: 'nav.audit',
    isAdministration: true,
  },
] as const satisfies ReadonlyArray<{
  readonly key: string;
  readonly permissions: readonly Permission[];
  readonly href: (websiteId: string) => string;
  readonly label: `nav.${string}`;
  readonly isAdministration: boolean;
}>;

type WebsiteSectionKey = (typeof SECTION_LIST)[number]['key'];

const SECTION_BY_KEY = new Map<WebsiteSectionKey, (typeof SECTION_LIST)[number]>(
  SECTION_LIST.map((section) => [section.key, section]),
);

interface WebsiteSection {
  readonly key: WebsiteSectionKey;
  readonly href: string;
  readonly label: (typeof SECTION_LIST)[number]['label'];
  readonly isAdministration: boolean;
}

/**
 * Display capabilities for the current actor. Screens show only what the actor
 * can use; this is never the sole protection because every application use case
 * authorizes independently.
 */
export interface WebsiteAccess {
  /** Whether the actor holds a specific permission in the active tenant scope. */
  readonly may: (permission: Permission) => boolean;
  /** Whether the actor can access a website section. */
  readonly maySection: (key: WebsiteSectionKey) => boolean;
  /** Accessible sections of a website, in display order. */
  readonly sections: (websiteId: string) => readonly WebsiteSection[];
  /**
   * Whether the request's active tenant matches `websiteId` (case-insensitive for canonical UUIDs).
   * Prevents uppercase UUID URL segments from failing closed against normalized lowercase tenant IDs.
   */
  readonly matchesWebsite: (websiteId: string) => boolean;
  /**
   * The request's selected membership scope, or `null` for platform/unassigned scope.
   * Memberships in other websites remain available through auth's accessible-website query.
   */
  readonly tenantId: string | null;
}

interface ResolvedAccess {
  readonly access: WebsiteAccess;
  readonly isUnauthenticated: boolean;
}

function createWebsiteAccess(
  held: ReadonlySet<Permission>,
  isSignInEnabled: boolean,
  tenantId: string | null,
): WebsiteAccess {
  const may = (permission: Permission): boolean => held.has(permission);

  const maySection = (key: WebsiteSectionKey): boolean => {
    if (key === 'users' && !isSignInEnabled) {
      return false;
    }
    return SECTION_BY_KEY.get(key)?.permissions.some(may) ?? false;
  };

  const sections = (websiteId: string): readonly WebsiteSection[] =>
    SECTION_LIST.filter((section) => maySection(section.key)).map((section) => ({
      key: section.key,
      href: section.href(websiteId),
      label: section.label,
      isAdministration: section.isAdministration,
    }));

  const matchesWebsite = (websiteId: string): boolean => {
    if (tenantId === null) {
      return false;
    }
    return tenantId === (normalizeUuid(websiteId) ?? websiteId);
  };

  return {
    may,
    maySection,
    sections,
    matchesWebsite,
    tenantId,
  };
}

/**
 * Resolves the actor once per request. Infrastructure failures escalate to `error.tsx`
 * instead of being swallowed into empty permissions or a false 404.
 */
const resolveActorAccess = cache(async (): Promise<ResolvedAccess> => {
  const result = await getAuthQueries().getCurrentActor.execute();
  if (result.isErr()) {
    if (result.error.kind === 'unauthorized') {
      return {
        access: createWebsiteAccess(new Set(), isAuthEnabled, null),
        isUnauthenticated: true,
      };
    }
    escalate(result.error);
  }

  const actor = result.value;
  const held = new Set(PERMISSIONS.filter((permission) => actorHasPermission(actor, permission)));
  // Reserved scopes (`platform`, `unassigned`) are not UUIDs and resolve to `null`.
  const tenantId = normalizeUuid(actor.tenantId);

  return {
    access: createWebsiteAccess(held, isAuthEnabled, tenantId),
    isUnauthenticated: false,
  };
});

/**
 * Resolved once per request so layouts and pages share one session lookup.
 * Use this for platform-level routes without a `[websiteId]` segment; use
 * `requireWebsiteAccess(websiteId)` inside any website- or booking-workspace route.
 */
export async function getWebsiteAccess(): Promise<WebsiteAccess> {
  return (await resolveActorAccess()).access;
}

/**
 * Resolves `WebsiteAccess` and enforces that the request's active tenant scope
 * matches the route's `websiteId`. Redirects unauthenticated requests to sign-in,
 * escalates infrastructure failures, and returns 404 on scope mismatch.
 */
export async function requireWebsiteAccess(websiteId: string): Promise<WebsiteAccess> {
  const { access, isUnauthenticated } = await resolveActorAccess();
  if (isUnauthenticated) {
    redirect({ href: authRoutes.signIn(), locale: await getLocale() });
  }
  if (!access.matchesWebsite(websiteId)) {
    notFound();
  }
  return access;
}
