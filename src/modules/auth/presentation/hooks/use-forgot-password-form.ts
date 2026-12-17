'use client';

import { useRef, useState, useTransition } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';

import { applyActionError } from '@lib/actions';

import { AUTH_ERROR_CODES } from '../../application/contracts/auth-constraints';
import { requestPasswordResetAction } from '../actions/request-password-reset-action';
import { requestPasswordResetSchema } from '../schemas/request-password-reset-schema';

import { useAuthErrorText } from './use-auth-error-text';

import type { RequestPasswordReset } from '../schemas/request-password-reset-schema';

// @unsaved-work none one e-mail field
export function useForgotPasswordForm() {
  const errorText = useAuthErrorText();
  const [isPending, startTransition] = useTransition();
  const [formErrorCode, setFormErrorCode] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const submitting = useRef(false);

  const form = useForm<RequestPasswordReset>({
    resolver: zodResolver(requestPasswordResetSchema),
    mode: 'onTouched',
    defaultValues: { email: '' },
  });
  const { errors, touchedFields } = form.formState;
  const email = useWatch({ control: form.control, name: 'email' });

  function handleSubmit(values: RequestPasswordReset) {
    if (submitting.current) {
      return;
    }
    submitting.current = true;
    setFormErrorCode(null);
    startTransition(async () => {
      try {
        const result = await requestPasswordResetAction(values);
        if (result.ok) {
          setSentTo(values.email.trim());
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
    email,
    isPending,
    sentTo,
    clearSentTo: () => {
      setSentTo(null);
    },
    formError: errorText(formErrorCode) ?? null,
    errorText,
    handleSubmit,
  };
}
