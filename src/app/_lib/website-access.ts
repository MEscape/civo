import { cache } from 'react';

import { notFound } from 'next/navigation';

import { getCurrentTenantId, getHeldPermissions, isAuthEnabled, PERMISSIONS } from '@modules/auth';
import type { Permission } from '@modules/auth';
import { bookingRoutes } from '@modules/booking/client';
import { builderRoutes } from '@modules/builder/client';
import { dataSourceRoutes } from '@modules/data-sources/client';
import { legalRoutes } from '@modules/legal/client';
import { mapRoutes } from '@modules/map/client';
import { mediaRoutes } from '@modules/media/client';
import { releaseRoutes } from '@modules/release/client';
import { websiteRoutes } from '@modules/website/client';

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

export type WebsiteSectionKey = (typeof SECTION_LIST)[number]['key'];

export interface WebsiteSection {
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
   * The request's selected membership scope, or `null` for platform/unassigned scope.
   * Memberships in other websites remain available through auth's accessible-website query.
   */
  readonly tenantId: string | null;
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
    const section = SECTION_LIST.find((candidate) => candidate.key === key);
    return section?.permissions.some(may) ?? false;
  };

  const sections = (websiteId: string): readonly WebsiteSection[] =>
    SECTION_LIST.filter((section) => maySection(section.key)).map((section) => ({
      key: section.key,
      href: section.href(websiteId),
      label: section.label,
      isAdministration: section.isAdministration,
    }));

  return {
    may,
    maySection,
    sections,
    tenantId,
  };
}

/**
 * Resolved once per request so layouts and pages share one session lookup.
 * Use this for platform-level routes without a `[websiteId]` segment; use
 * `requireWebsiteAccess(websiteId)` inside any website- or booking-workspace route.
 */
export const getWebsiteAccess = cache(async (): Promise<WebsiteAccess> => {
  const [held, tenantId] = await Promise.all([
    getHeldPermissions(PERMISSIONS),
    getCurrentTenantId(),
  ]);
  return createWebsiteAccess(held, isAuthEnabled, tenantId);
});

/**
 * Resolves `WebsiteAccess` and enforces that the request's active tenant scope
 * matches the route's `websiteId`. Prevents child pages from evaluating session
 * permissions against a mismatched URL segment during concurrent or soft renders.
 */
export async function requireWebsiteAccess(websiteId: string): Promise<WebsiteAccess> {
  const access = await getWebsiteAccess();
  if (access.tenantId !== websiteId) {
    notFound();
  }
  return access;
}
