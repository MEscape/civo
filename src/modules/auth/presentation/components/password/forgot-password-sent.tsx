'use client';

import { useId, useRef, useState, useTransition } from 'react';

import { ArrowLeft, Check, MailCheck } from '@components/icons/icons';
import { Button } from '@components/ui/button';

import { useCountdown } from '@hooks/use-countdown';

import { useTranslations } from '@i18n/client';

import { SECONDS_PER_MINUTE } from '@lib/utils';

import {
  AUTH_ERROR_CODES,
  AUTH_LINK_LIFETIME_SECONDS,
} from '../../../application/contracts/auth-constraints';
import { requestPasswordResetAction } from '../../actions/request-password-reset-action';
import { useAuthErrorText } from '../../hooks/use-auth-error-text';
import { authRoutes } from '../../routes';
import { AuthFormAlert } from '../shared/auth-form-alert';
import { AuthLink } from '../shared/auth-link';
import { AuthPanel } from '../shared/auth-panel';

const LINK_LIFETIME_MINUTES = AUTH_LINK_LIFETIME_SECONDS / SECONDS_PER_MINUTE;
const RESEND_WAIT_SECONDS = 60;

export interface ForgotPasswordSentProps {
  readonly email: string;
  readonly onChangeAddress: () => void;
}

export function ForgotPasswordSent({ email, onChangeAddress }: ForgotPasswordSentProps) {
  const t = useTranslations('auth');
  const errorText = useAuthErrorText();
  const id = useId();
  const { secondsLeft, restart } = useCountdown(RESEND_WAIT_SECONDS);
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [hasResent, setHasResent] = useState(false);
  const submitting = useRef(false);

  function handleResend() {
    if (submitting.current) {
      return;
    }
    submitting.current = true;
    setErrorCode(null);
    setHasResent(false);
    startTransition(async () => {
      try {
        const result = await requestPasswordResetAction({ email });
        if (result.ok) {
          setHasResent(true);
          restart();
          return;
        }
        setErrorCode(result.error.code);
      } catch {
        setErrorCode(AUTH_ERROR_CODES.providerFailed);
      } finally {
        submitting.current = false;
      }
    });
  }

  return (
    <AuthPanel
      icon={MailCheck}
      tone="success"
      title={t('forgotPassword.successTitle')}
      description={t('forgotPassword.success', { minutes: LINK_LIFETIME_MINUTES })}
      footer={
        <AuthLink href={authRoutes.signIn()} className="inline-flex items-center gap-1.5">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t('forgotPassword.backToSignIn')}
        </AuthLink>
      }
    >
      <div className="space-y-1 rounded-token border border-border bg-canvas px-4 py-3 text-center">
        <p className="text-xs text-copy-muted">{t('forgotPassword.sentTo')}</p>
        <p className="font-medium break-all text-copy">{email}</p>
      </div>

      <p className="text-center text-sm text-copy-muted">{t('forgotPassword.checkSpam')}</p>

      <div className="space-y-3">
        <AuthFormAlert id={`${id}-error`} message={errorText(errorCode) ?? null} />
        {hasResent && (
          <p
            role="status"
            className="flex items-center justify-center gap-1.5 text-sm text-success"
          >
            <Check className="size-4" aria-hidden="true" />
            {t('forgotPassword.resent')}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            disabled={isPending || secondsLeft > 0}
            className="sm:flex-1"
            onClick={handleResend}
          >
            {secondsLeft > 0
              ? t('forgotPassword.resendIn', { seconds: secondsLeft })
              : t('forgotPassword.resend')}
          </Button>
          <Button type="button" variant="ghost" className="sm:flex-1" onClick={onChangeAddress}>
            {t('forgotPassword.differentAddress')}
          </Button>
        </div>
      </div>
    </AuthPanel>
  );
}
