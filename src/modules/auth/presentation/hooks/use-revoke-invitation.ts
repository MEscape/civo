'use client';

import { useRef, useState, useTransition } from 'react';

import { AUTH_ERROR_CODES } from '../../application/contracts/auth-constraints';
import { revokeInvitationAction } from '../actions/revoke-invitation-action';

/**
 * Withdrawing an invitation behind a confirmation dialog. Closes the dialog on both failure and
 * unexpected rejection so the inline row error is immediately visible.
 */
export function useRevokeInvitation(invitationId: string, tenantId: string | undefined) {
  const [isAsking, setIsAsking] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const submitting = useRef(false);

  function handleOpen() {
    setErrorCode(null);
    setIsAsking(true);
  }

  function handleCancel() {
    if (!submitting.current) {
      setIsAsking(false);
    }
  }

  function handleConfirm() {
    if (submitting.current) {
      return;
    }
    submitting.current = true;
    setErrorCode(null);
    startTransition(async () => {
      try {
        const result = await revokeInvitationAction({ invitationId, tenantId });
        if (!result.ok) {
          setErrorCode(result.error.code);
        }
      } catch {
        setErrorCode(AUTH_ERROR_CODES.invitationFailed);
      } finally {
        setIsAsking(false);
        submitting.current = false;
      }
    });
  }

  return { isAsking, isPending, errorCode, handleOpen, handleCancel, handleConfirm };
}
