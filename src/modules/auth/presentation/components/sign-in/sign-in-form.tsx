'use client';

import { useId, useRef, useState, useTransition } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';

import { Info, Lock } from '@components/icons/icons';
import { Alert } from '@components/ui/alert';

import { useRouter } from '@i18n';

import { useTranslations } from '@i18n/client';

import { applyActionError } from '@lib/actions';

import { AUTH_ERROR_CODES } from '../../../application/contracts/auth-constraints';
import { signInAction } from '../../actions/sign-in-action';
import { useAuthErrorText } from '../../hooks/use-auth-error-text';
import { authRoutes } from '../../routes';
import { signInSchema } from '../../schemas/sign-in-schema';
import { PasswordField } from '../password/password-field';
import { AuthEmailField } from '../shared/auth-email-field';
import { AuthFormAlert } from '../shared/auth-form-alert';
import { AuthLink } from '../shared/auth-link';
import { AuthPanel } from '../shared/auth-panel';
import { AuthSubmitButton } from '../shared/auth-submit-button';

import type { SignIn } from '../../schemas/sign-in-schema';

// @unsaved-work none credentials; nothing worth keeping
export interface SignInFormProps {
  /** Where to go afterwards; the server re-checks it, so this is never trusted. */
  readonly returnTo?: string | undefined;
}

export function SignInForm({ returnTo }: SignInFormProps) {
  const t = useTranslations('auth');
  const errorText = useAuthErrorText();
  const router = useRouter();
  const id = useId();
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

  return (
    <AuthPanel
      icon={Lock}
      title={t('signIn.title')}
      description={t('signIn.description')}
      footer={t('signIn.byInvitation')}
    >
      <form
        onSubmit={(event) => {
          void form.handleSubmit(handleSubmit)(event);
        }}
        noValidate
        aria-busy={isPending}
        className="space-y-5"
      >
        {returnTo !== undefined && (
          <Alert variant="info" role="status">
            <Info className="size-4" aria-hidden="true" />
            <div className="text-sm">{t('signIn.continueNotice')}</div>
          </Alert>
        )}
        <AuthEmailField
          id={`${id}-email`}
          label={t('signIn.email')}
          registration={form.register('email')}
          value={email}
          error={errorText(errors.email?.message)}
          isTouched={touchedFields.email === true}
          onAccept={(accepted) => {
            form.setValue('email', accepted, { shouldDirty: true, shouldValidate: true });
          }}
        />
        <PasswordField
          id={`${id}-password`}
          label={t('signIn.password')}
          autoComplete="current-password"
          labelAction={
            <AuthLink href={authRoutes.forgotPassword()} className="text-xs">
              {t('signIn.forgotPassword')}
            </AuthLink>
          }
          error={errorText(errors.password?.message)}
          {...form.register('password')}
        />

        <AuthFormAlert id={`${id}-form-error`} message={errorText(formErrorCode) ?? null} />

        <AuthSubmitButton
          isPending={isPending}
          label={t('signIn.submit')}
          pendingLabel={t('signIn.submitting')}
        />
      </form>
    </AuthPanel>
  );
}
