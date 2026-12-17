'use client';

import { useRef, useState, useTransition } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';

import { applyActionError } from '@lib/actions';

import { AUTH_ERROR_CODES } from '../../application/contracts/auth-constraints';
import { resetPasswordAction } from '../actions/reset-password-action';
import { resetPasswordFormSchema } from '../schemas/reset-password-schema';

import { useAuthErrorText } from './use-auth-error-text';

import type { ResetPasswordForm as ResetPasswordValues } from '../schemas/reset-password-schema';

// @unsaved-work none a one-step form that sets a password; nothing is edited
export function useResetPasswordForm(token: string) {
  const errorText = useAuthErrorText();
  const [isPending, startTransition] = useTransition();
  const [formErrorCode, setFormErrorCode] = useState<string | null>(null);
  const [isDone, setIsDone] = useState(false);
  const submitting = useRef(false);

  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordFormSchema),
    mode: 'onTouched',
    defaultValues: { newPassword: '', confirmPassword: '' },
  });
  const { errors, touchedFields } = form.formState;
  const [newPassword, confirmPassword] = useWatch({
    control: form.control,
    name: ['newPassword', 'confirmPassword'],
  });

  function handleSubmit(values: ResetPasswordValues) {
    if (submitting.current) {
      return;
    }
    submitting.current = true;
    setFormErrorCode(null);
    startTransition(async () => {
      try {
        const result = await resetPasswordAction({
          token,
          newPassword: values.newPassword,
        });
        if (result.ok) {
          setIsDone(true);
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
    newPassword,
    confirmPassword,
    isPending,
    isDone,
    formError: errorText(formErrorCode) ?? null,
    errorText,
    handleSubmit,
  };
}
