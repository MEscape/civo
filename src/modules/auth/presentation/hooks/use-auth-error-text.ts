'use client';

import { useTranslations } from '@i18n/client';

import { MESSAGE_PARAMS, messageKeyForCode } from '../messages/message-keys';

/** Translates a stable auth error/validation code into localized UI copy. */
export function useAuthErrorText(): (code: string | null | undefined) => string | undefined {
  const t = useTranslations('auth');
  return (code) =>
    code === undefined || code === null ? undefined : t(messageKeyForCode(code), MESSAGE_PARAMS);
}
