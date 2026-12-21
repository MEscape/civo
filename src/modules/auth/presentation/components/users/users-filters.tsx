import {
  ANY_FILTER_VALUE,
  FilterBar,
  FilterSearchField,
  FilterSelect,
} from '@components/shared/filter-bar';

import type { Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { PAGE_SIZE_OPTIONS } from '@lib/pagination';
import { buildQueryString } from '@lib/utils';

import { PLATFORM_ADMIN_ROLE, ROLES } from '../../../application/contracts/auth-constraints';
import { ROLE_MESSAGE_KEYS } from '../../messages/message-keys';

import type { PlatformRole, TenantRole } from '../../../application/contracts/auth-constraints';

interface UsersFiltersProps {
  readonly locale?: Locale | undefined;
  readonly pathname: string;
  readonly text: string | null;
  readonly role: TenantRole | PlatformRole | null;
  readonly pageSize: number;
  /** Kept across a new search, so filtering does not reset the sort. */
  readonly sort: string;
  /** The websites to filter by, across websites only; absent inside one website. */
  readonly websites?: ReadonlyArray<{ readonly id: string; readonly name: string }>;
  readonly websiteId?: string | null;
}

export async function UsersFilters({
  locale,
  pathname,
  text,
  role,
  pageSize,
  sort,
  websites,
  websiteId,
}: UsersFiltersProps) {
  const t = await (locale === undefined
    ? getTranslations('auth')
    : getTranslations({ locale, namespace: 'auth' }));

  const roleOptions = [
    { value: ANY_FILTER_VALUE, label: t('users.filters.anyRole') },
    ...ROLES.map((candidate) => ({ value: candidate, label: t(ROLE_MESSAGE_KEYS[candidate]) })),
    { value: PLATFORM_ADMIN_ROLE, label: t('users.roles.platformAdmin') },
  ];
  const sizeOptions = PAGE_SIZE_OPTIONS.map((size) => ({
    value: String(size),
    label: t('users.filters.perPage', { size }),
  }));
  const websiteOptions =
    websites === undefined
      ? undefined
      : [
          { value: ANY_FILTER_VALUE, label: t('users.filters.anyWebsite') },
          ...websites.map((website) => ({ value: website.id, label: website.name })),
          ...(websiteId !== null &&
          websiteId !== undefined &&
          !websites.some((website) => website.id === websiteId)
            ? [{ value: websiteId, label: websiteId }]
            : []),
        ];

  return (
    <FilterBar
      key={JSON.stringify({ text, role, pageSize, sort, websiteId })}
      action={pathname}
      label={t('users.filters.search')}
      applyLabel={t('users.filters.apply')}
      resetLabel={t('users.filters.reset')}
      resetHref={`${pathname}${buildQueryString({ sort })}`}
      className="border-b border-border px-4 py-3"
    >
      <FilterSearchField
        id="users-q"
        name="q"
        label={t('users.filters.search')}
        defaultValue={text ?? ''}
        placeholder={t('users.filters.search')}
      />
      {websiteOptions !== undefined && (
        <FilterSelect
          id="users-website"
          name="website"
          label={t('users.filters.website')}
          defaultValue={websiteId ?? ANY_FILTER_VALUE}
          options={websiteOptions}
        />
      )}
      <FilterSelect
        id="users-role"
        name="role"
        label={t('users.filters.role')}
        defaultValue={role ?? ANY_FILTER_VALUE}
        options={roleOptions}
      />
      <FilterSelect
        id="users-size"
        name="pageSize"
        label={t('users.filters.pageSize')}
        defaultValue={String(pageSize)}
        options={sizeOptions}
      />
      <input type="hidden" name="sort" value={sort} />
    </FilterBar>
  );
}
