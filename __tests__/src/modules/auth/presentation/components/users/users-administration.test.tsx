import type { ReactNode } from 'react';

import { render, screen } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { toTenantId } from '@modules/auth/domain/models/ids';
import { UsersAdministration } from '@modules/auth/presentation/components/users/users-administration';
import en from '@modules/auth/presentation/i18n/en.json';

import { toPage } from '@lib/pagination';
import { okAsync } from '@lib/result';

const SITE_ONE = toTenantId('00000000-0000-4000-8000-000000000001');
const SITE_TRUNCATED = toTenantId('00000000-0000-4000-8000-000000000099');

const mockQueries = vi.hoisted(() => ({
  canManagePlatform: false,
  lastWebsiteHrefs: undefined as Readonly<Record<string, string>> | undefined,
  globalUsers: [] as ReadonlyArray<{
    readonly id: string;
    readonly email: string;
    readonly name: string;
    readonly emailVerified: boolean;
    readonly createdAt: Date;
    readonly isPlatformAdmin: boolean;
    readonly memberships: ReadonlyArray<{
      readonly tenantId: string;
      readonly roles: readonly ['viewer'];
    }>;
  }>,
}));

vi.mock('@i18n/server', () => ({
  getMessages: () => Promise.resolve({}),
  getTranslations: async () => createTranslator({ locale: 'en', messages: en, namespace: 'auth' }),
  getAppFormatters: async () => ({ date: () => '2026-10-29' }),
}));

vi.mock('@i18n', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock('@components/providers/i18n-provider', () => ({
  I18nProvider: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('@components/providers/unsaved-changes-provider', () => ({
  UnsavedChangesProvider: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('@modules/auth/presentation/components/users/users-table', () => ({
  UsersTable: ({ websiteHrefs }: { readonly websiteHrefs?: Readonly<Record<string, string>> }) => {
    mockQueries.lastWebsiteHrefs = websiteHrefs;
    return <div data-testid="users-table" />;
  },
}));

vi.mock('@modules/auth/presentation/components/users/users-filters', () => ({
  UsersFilters: () => <div data-testid="users-filters" />,
}));

vi.mock('@modules/auth/presentation/components/users/open-invitations', () => ({
  OpenInvitations: () => <div data-testid="open-invitations" />,
}));

vi.mock('@modules/auth/composition', () => ({
  getAuthQueries: () => ({
    listUsers: {
      execute: () =>
        okAsync({
          users: toPage([], 0, { page: 1, pageSize: 25 }),
          tenantId: SITE_ONE,
          websiteName: 'Town',
          selfId: 'actor',
          canManage: true,
          isTruncated: false,
        }),
    },
    listPlatformUsers: {
      execute: () =>
        okAsync({
          users: toPage([...mockQueries.globalUsers], mockQueries.globalUsers.length, {
            page: 1,
            pageSize: 25,
          }),
          selfId: 'actor',
          isTruncated: false,
          canManagePlatform: mockQueries.canManagePlatform,
          manageableTenantIds: mockQueries.canManagePlatform ? null : [SITE_ONE],
        }),
    },
    listInvitations: {
      execute: () => okAsync({ ...toPage([], 0, { page: 1, pageSize: 20 }), isTruncated: false }),
    },
    listManageableWebsites: {
      execute: () => okAsync({ websites: [{ id: SITE_ONE, name: 'Town' }], isTruncated: false }),
    },
  }),
}));

describe('UsersAdministration header framing', () => {
  it('renders the website header for website scope', async () => {
    mockQueries.canManagePlatform = false;
    render(
      await UsersAdministration({
        locale: 'en',
        pathname: `/websites/${SITE_ONE}/users`,
        scope: { kind: 'website', websiteId: SITE_ONE, globalUsersHref: '/websites/users' },
        searchParams: {},
      }),
    );

    expect(screen.getByRole('heading', { name: en.auth.users.title })).toBeInTheDocument();
    expect(screen.getByText(en.auth.users.description)).toBeInTheDocument();
  });

  it('renders the platform header description for global scope with platform authority', async () => {
    mockQueries.canManagePlatform = true;
    render(
      await UsersAdministration({
        locale: 'en',
        pathname: '/websites/users',
        scope: { kind: 'global', websiteUsersHref: (id) => `/websites/${id}/users` },
        searchParams: {},
      }),
    );

    expect(screen.getByRole('heading', { name: en.auth.users.global.title })).toBeInTheDocument();
    expect(screen.getByText(en.auth.users.global.platformDescription)).toBeInTheDocument();
  });

  it('renders the website-scoped description for global scope with website-manager authority', async () => {
    mockQueries.canManagePlatform = false;
    render(
      await UsersAdministration({
        locale: 'en',
        pathname: '/websites/users',
        scope: { kind: 'global', websiteUsersHref: (id) => `/websites/${id}/users` },
        searchParams: {},
      }),
    );

    expect(screen.getByRole('heading', { name: en.auth.users.global.title })).toBeInTheDocument();
    expect(screen.getByText(en.auth.users.global.description)).toBeInTheDocument();
  });

  it('builds websiteHrefs for user memberships beyond a truncated selector list', async () => {
    mockQueries.canManagePlatform = true;
    mockQueries.lastWebsiteHrefs = undefined;
    mockQueries.globalUsers = [
      {
        id: 'ada',
        email: 'ada@example.org',
        name: 'Ada',
        emailVerified: true,
        createdAt: new Date(0),
        isPlatformAdmin: false,
        memberships: [{ tenantId: SITE_TRUNCATED, roles: ['viewer'] }],
      },
    ];
    render(
      await UsersAdministration({
        locale: 'en',
        pathname: '/websites/users',
        scope: { kind: 'global', websiteUsersHref: (id) => `/websites/${id}/users` },
        searchParams: {},
      }),
    );

    expect(mockQueries.lastWebsiteHrefs).toEqual({
      [SITE_ONE]: `/websites/${SITE_ONE}/users`,
      [SITE_TRUNCATED]: `/websites/${SITE_TRUNCATED}/users`,
    });
  });
});
