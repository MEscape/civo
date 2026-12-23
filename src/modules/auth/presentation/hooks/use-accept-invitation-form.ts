'use client';

import { useRef, useState, useTransition } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';

import { applyActionError } from '@lib/actions';

import { AUTH_ERROR_CODES } from '../../application/contracts/auth-constraints';
import { acceptInvitationAction } from '../actions/accept-invitation-action';
import { acceptInvitationSchema } from '../schemas/accept-invitation-schema';

import { useAuthErrorText } from './use-auth-error-text';

import type { AcceptInvitationOutcome } from '../../application/contracts/invitation-views';
import type { AcceptInvitation } from '../schemas/accept-invitation-schema';

// @unsaved-work none a one-step form that sets a password; nothing is edited
export function useAcceptInvitationForm(token: string, requiresExistingAccount: boolean) {
  const errorText = useAuthErrorText();
  const [isPending, startTransition] = useTransition();
  const [formErrorCode, setFormErrorCode] = useState<string | null>(null);
  const [status, setStatus] = useState<AcceptInvitationOutcome['status'] | null>(null);
  const submitting = useRef(false);

  const form = useForm<AcceptInvitation>({
    resolver: zodResolver(acceptInvitationSchema),
    mode: 'onTouched',
    defaultValues: requiresExistingAccount
      ? { token }
      : { token, name: '', password: '', confirmPassword: '' },
  });
  const { errors, touchedFields } = form.formState;
  const [name, password, confirmPassword] = useWatch({
    control: form.control,
    name: ['name', 'password', 'confirmPassword'],
  });

  function handleSubmit(values: AcceptInvitation) {
    if (submitting.current) {
      return;
    }
    submitting.current = true;
    setFormErrorCode(null);
    startTransition(async () => {
      try {
        const payload = requiresExistingAccount
          ? { token: values.token }
          : { token: values.token, name: values.name, password: values.password };
        const result = await acceptInvitationAction(payload);
        if (result.ok) {
          setStatus(result.data.status);
          return;
        }
        setFormErrorCode(applyActionError(result.error, form.setError));
      } catch {
        setFormErrorCode(AUTH_ERROR_CODES.providerFailed);
      } finally {
        submitting.current = false;
      }
    });
  }

  return {
    form,
    errors,
    touchedFields,
    name: name ?? '',
    password: password ?? '',
    confirmPassword: confirmPassword ?? '',
    status,
    isPending,
    isDone: status !== null,
    formError: errorText(formErrorCode) ?? null,
    errorText,
    handleSubmit,
  };
}
