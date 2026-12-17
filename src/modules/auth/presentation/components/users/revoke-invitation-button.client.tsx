'use client';

import { useId } from 'react';

import { Trash2 } from '@components/icons/icons';
import { ConfirmDialog } from '@components/shared/dialog';
import { FieldMessage } from '@components/shared/field';
import { Button } from '@components/ui/button';

import { useTranslations } from '@i18n/client';

import { useAuthErrorText } from '../../hooks/use-auth-error-text';
import { useRevokeInvitation } from '../../hooks/use-revoke-invitation';

export interface RevokeInvitationButtonProps {
  readonly invitationId: string;
  readonly email: string;
  readonly tenantId?: string | undefined;
}

export function RevokeInvitationButton({
  invitationId,
  email,
  tenantId,
}: RevokeInvitationButtonProps) {
  const t = useTranslations('auth');
  const errorText = useAuthErrorText();
  const id = useId();
  const { isAsking, isPending, errorCode, handleOpen, handleCancel, handleConfirm } =
    useRevokeInvitation(invitationId, tenantId);

  return (
    <div className="flex shrink-0 flex-col items-end gap-1" aria-busy={isPending}>
      <Button
        type="button"
        size="sm"
        variant="destructive-ghost"
        disabled={isPending}
        aria-label={t('users.invitations.revoke', { email })}
        onClick={handleOpen}
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
        {t('users.invitations.withdraw')}
      </Button>
      <FieldMessage
        id={`${id}-error`}
        message={errorText(errorCode)}
        className="max-w-xs text-right"
      />
      <ConfirmDialog
        open={isAsking}
        isPending={isPending}
        title={t('users.invitations.confirmTitle')}
        description={t('users.invitations.confirmDescription', { email })}
        confirmLabel={t('users.invitations.confirm')}
        cancelLabel={t('users.invitations.cancel')}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </div>
  );
}
