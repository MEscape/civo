'use client';

import { useId } from 'react';

import { Info, Lock } from '@components/icons/icons';
import { Alert } from '@components/ui/alert';

import { useTranslations } from '@i18n/client';

import { useSignInForm } from '../../hooks/use-sign-in-form';
import { authRoutes } from '../../routes';
import { PasswordField } from '../password/password-field';
import { AuthEmailField } from '../shared/auth-email-field';
import { AuthFormAlert } from '../shared/auth-form-alert';
import { AuthLink } from '../shared/auth-link';
import { AuthPanel } from '../shared/auth-panel';
import { AuthSubmitButton } from '../shared/auth-submit-button';

interface SignInFormProps {
  /** Where to go afterwards; the server re-checks it, so this is never trusted. */
  readonly returnTo?: string | undefined;
}

export function SignInForm({ returnTo }: SignInFormProps) {
  const t = useTranslations('auth');
  const id = useId();
  const signIn = useSignInForm(returnTo);
  const { form, errors, touchedFields, email, errorText } = signIn;

  return (
    <AuthPanel
      icon={Lock}
      title={t('signIn.title')}
      description={t('signIn.description')}
      footer={t('signIn.byInvitation')}
    >
      <form
        onSubmit={(event) => {
          void form.handleSubmit(signIn.handleSubmit)(event);
        }}
        noValidate
        aria-busy={signIn.isPending}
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

        <AuthFormAlert id={`${id}-form-error`} message={signIn.formError} />

        <AuthSubmitButton
          isPending={signIn.isPending}
          label={t('signIn.submit')}
          pendingLabel={t('signIn.submitting')}
        />
      </form>
    </AuthPanel>
  );
}
