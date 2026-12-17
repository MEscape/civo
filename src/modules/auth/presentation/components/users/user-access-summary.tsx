import { TableRowDetailsTrigger } from '@components/shared/table-row-details';
import { Badge } from '@components/ui/badge';

import { ROLE_MESSAGE_KEYS } from '../../messages/message-keys';

import type { PlatformUserView } from '../../../application/contracts/user-views';
import type { AuthTranslator } from '../../translation/translator';

/** Roles named on the line: across websites the website's name takes room there, so only one. */
const summaryLimitOf = (isGlobal: boolean) => (isGlobal ? 1 : 2);

export function hasAccessDetails(user: PlatformUserView, isGlobal: boolean): boolean {
  return (
    user.memberships.length > 1 ||
    user.memberships.some(({ roles }) => roles.length > summaryLimitOf(isGlobal))
  );
}

export function UserAccessSummary({
  user,
  websiteNames,
  isGlobal,
  t,
}: {
  readonly user: PlatformUserView;
  readonly websiteNames: ReadonlyMap<string, string>;
  readonly isGlobal: boolean;
  readonly t: AuthTranslator;
}) {
  const first = user.memberships[0];
  if (first === undefined) {
    return <span className="text-sm text-copy-muted">{t('users.table.noWebsiteAccess')}</span>;
  }
  const shown = first.roles.slice(0, summaryLimitOf(isGlobal));
  const more = first.roles.length - shown.length + (isGlobal ? user.memberships.length - 1 : 0);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {isGlobal && (
        <span className="mr-1 max-w-full truncate text-sm font-medium">
          {websiteNames.get(first.tenantId) ?? first.tenantId}
        </span>
      )}
      {shown.map((role) => (
        <Badge key={role} variant="outline">
          {t(ROLE_MESSAGE_KEYS[role])}
        </Badge>
      ))}
      {more > 0 && <TableRowDetailsTrigger label={t('users.table.moreRoles', { count: more })} />}
    </div>
  );
}
