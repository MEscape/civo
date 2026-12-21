import type { ReactNode } from 'react';

import { Mail } from '@components/icons/icons';
import { EmptyState } from '@components/layout/layout-primitives';
import { DataPanel } from '@components/shared/data-panel';
import { Badge } from '@components/ui/badge';

import type { Locale } from '@i18n';

import { getAppFormatters, getTranslations } from '@i18n/server';

import { PLATFORM_ADMIN_ROLE } from '../../../application/contracts/auth-constraints';
import { ROLE_MESSAGE_KEYS } from '../../messages/message-keys';

import { RevokeInvitationButton } from './revoke-invitation-button.client';

import type { InvitationView } from '../../../application/contracts/user-views';

interface OpenInvitationsProps {
  readonly locale?: Locale | undefined;
  readonly invitations: readonly InvitationView[];
  readonly total: number;
  readonly pagination?: ReactNode;
  /** Across websites each invitation names its website; inside one website they all go there. */
  readonly isGlobal: boolean;
}

/** The invitations nobody has accepted yet, each with a way to withdraw it. */
export async function OpenInvitations({
  locale,
  invitations,
  total,
  pagination,
  isGlobal,
}: OpenInvitationsProps) {
  const [t, formats] = await Promise.all([
    locale === undefined ? getTranslations('auth') : getTranslations({ locale, namespace: 'auth' }),
    getAppFormatters(),
  ]);

  return (
    <DataPanel
      title={t('users.invitations.title')}
      meta={t('users.invitations.count', { count: total })}
      footer={pagination}
    >
      {invitations.length === 0 ? (
        <EmptyState
          className="py-10"
          icon={<Mail className="size-6" aria-hidden="true" />}
          title={t('users.invitations.none')}
        />
      ) : (
        <ul className="divide-y divide-border">
          {invitations.map((invitation) => {
            const expiresIso = invitation.expiresAt.toISOString();
            return (
              <li key={invitation.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 space-y-1">
                  <p className="break-all text-sm font-medium text-copy">{invitation.email}</p>
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-copy-muted">
                    <Badge variant="outline">{t(ROLE_MESSAGE_KEYS[invitation.role])}</Badge>
                    {isGlobal && (
                      <span>
                        {invitation.role === PLATFORM_ADMIN_ROLE
                          ? t('users.invite.platformTarget')
                          : (invitation.websiteName ?? invitation.tenantId)}
                      </span>
                    )}
                    <time dateTime={expiresIso}>
                      {t('users.invitations.expires', { date: formats.date(expiresIso) })}
                    </time>
                  </p>
                </div>
                <RevokeInvitationButton
                  invitationId={invitation.id}
                  email={invitation.email}
                  tenantId={invitation.tenantId}
                />
              </li>
            );
          })}
        </ul>
      )}
    </DataPanel>
  );
}
