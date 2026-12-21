'use client';

import { useRef, useState, useTransition } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';

import { useRouter } from '@i18n';

import { applyActionError } from '@lib/actions';

import { AUTH_ERROR_CODES } from '../../application/contracts/auth-constraints';
import { signInAction } from '../actions/sign-in-action';
import { signInSchema } from '../schemas/sign-in-schema';

import { useAuthErrorText } from './use-auth-error-text';

import type { SignIn } from '../schemas/sign-in-schema';

// @unsaved-work none credentials; nothing worth keeping
export function useSignInForm(returnTo: string | undefined) {
  const errorText = useAuthErrorText();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [formErrorCode, setFormErrorCode] = useState<string | null>(null);
  const submitting = useRef(false);

  const form = useForm<SignIn>({
    resolver: zodResolver(signInSchema),
    mode: 'onTouched',
    defaultValues: { email: '', password: '' },
  });
  const { errors, touchedFields } = form.formState;
  const email = useWatch({ control: form.control, name: 'email' });

  function handleSubmit(values: SignIn) {
    if (submitting.current) {
      return;
    }
    submitting.current = true;
    setFormErrorCode(null);
    startTransition(async () => {
      try {
        const result = await signInAction({ ...values, returnTo });
        if (result.ok) {
          router.push(result.data.redirectTo);
          return;
        }
        // Keep the email so it can be corrected, but never leave a rejected password behind.
        form.resetField('password');
        const formError = applyActionError(result.error, form.setError);
        setFormErrorCode(formError);
        if (formError !== null) {
          form.setFocus('password');
        }
        submitting.current = false;
      } catch {
        form.resetField('password');
        setFormErrorCode(AUTH_ERROR_CODES.providerFailed);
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
    formError: errorText(formErrorCode) ?? null,
    errorText,
    handleSubmit,
  };
}
