import type { ReactNode } from 'react';

import { Search, UserPlus } from '@components/icons/icons';
import { EmptyState } from '@components/layout/layout-primitives';
import { DataPanel } from '@components/shared/data-panel';
import { ResponsiveTable } from '@components/shared/responsive-table';
import { buttonVariants } from '@components/ui/button';

import { Link } from '@i18n';
import type { Locale } from '@i18n';

import { getAppFormatters, getTranslations } from '@i18n/server';

import type { SortSpec } from '@lib/pagination';

import { UserAccessDetails } from './user-access-details';
import { hasAccessDetails } from './user-access-summary';
import { usersTableColumns } from './users-table-columns';

import type { UserSortField } from '../../../application/contracts/auth-constraints';
import type { PlatformUserView } from '../../../application/contracts/user-views';
import type { UsersScope } from '../../loaders/load-users-administration';
import type { AuthTranslator } from '../../translation/translator';

interface UsersTableProps {
  readonly locale?: Locale | undefined;
  readonly users: readonly PlatformUserView[];
  readonly selfId: string;
  readonly scope: UsersScope['kind'];
  readonly canManage: boolean;
  readonly canManagePlatform: boolean;
  readonly websites: ReadonlyArray<{ readonly id: string; readonly name: string }>;
  readonly manageableTenantIds: readonly string[] | null;
  readonly websiteHrefs?: Readonly<Record<string, string>> | undefined;
  readonly globalUsersHref?: string | undefined;
  readonly sort: SortSpec<UserSortField>;
  readonly sortHref: (field: UserSortField) => string;
  readonly total: number;
  readonly toolbar?: ReactNode;
  readonly pagination?: ReactNode;
  readonly isFiltered: boolean;
  readonly resetHref: string;
  readonly inviteHref?: string | undefined;
}

interface UsersEmptyStateProps {
  readonly t: AuthTranslator;
  readonly isFiltered: boolean;
  readonly resetHref: string;
  readonly inviteHref?: string | undefined;
}

function UsersEmptyState({ t, isFiltered, resetHref, inviteHref }: UsersEmptyStateProps) {
  if (isFiltered) {
    return (
      <EmptyState
        className="py-10"
        icon={<Search className="size-6" aria-hidden="true" />}
        title={t('users.table.noMatch')}
        description={t('users.table.noMatchDescription')}
        action={
          <Link href={resetHref} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            {t('users.filters.reset')}
          </Link>
        }
      />
    );
  }
  return (
    <EmptyState
      className="py-10"
      icon={<UserPlus className="size-6" aria-hidden="true" />}
      title={t('users.table.empty')}
      description={t('users.table.emptyDescription')}
      action={
        inviteHref === undefined ? undefined : (
          <Link href={inviteHref} className={buttonVariants({ size: 'sm' })}>
            <UserPlus className="size-4" aria-hidden="true" />
            {t('users.invite.action')}
          </Link>
        )
      }
    />
  );
}

export async function UsersTable({
  locale,
  users,
  selfId,
  scope,
  canManage,
  canManagePlatform,
  websites,
  manageableTenantIds,
  websiteHrefs,
  globalUsersHref,
  sort,
  sortHref,
  total,
  toolbar,
  pagination,
  isFiltered,
  resetHref,
  inviteHref,
}: UsersTableProps) {
  const [t, format] = await Promise.all([
    locale === undefined ? getTranslations('auth') : getTranslations({ locale, namespace: 'auth' }),
    getAppFormatters(),
  ]);
  const websiteNames = new Map(websites.map((website) => [website.id, website.name]));

  return (
    <DataPanel
      title={t('users.table.title')}
      meta={t('users.table.count', { count: total })}
      footer={pagination}
    >
      {toolbar}
      <ResponsiveTable
        label={t('users.table.title')}
        rows={users}
        rowKey={(user) => user.id}
        rowDetails={(user) =>
          hasAccessDetails(user, scope === 'global') ? (
            <UserAccessDetails user={user} websiteNames={websiteNames} scope={scope} t={t} />
          ) : null
        }
        columns={usersTableColumns({
          t,
          format,
          selfId,
          scope,
          canManage,
          canManagePlatform,
          websites,
          websiteNames,
          manageableTenantIds,
          websiteHrefs,
          globalUsersHref,
          sort,
          sortHref,
        })}
        state={{
          kind: 'ready',
          empty: (
            <UsersEmptyState
              t={t}
              isFiltered={isFiltered}
              resetHref={resetHref}
              inviteHref={inviteHref}
            />
          ),
        }}
      />
    </DataPanel>
  );
}
