import { useTranslations } from '@i18n/client';

import { messagesByPath } from '../forms/field-errors';
import { MESSAGE_PARAMS, messageKeyForCode } from '../messages/message-keys';

/** A form's error codes in the words of the current language. */
export function useFormMessages() {
  const t = useTranslations('booking');
  const textOf = (code: string) => t(messageKeyForCode(code), MESSAGE_PARAMS);

  return {
    /** The message of one code, for a field that may have none. */
    errorText: (code: string | undefined) => (code === undefined ? undefined : textOf(code)),
    /** The messages under a part of the form's errors, by path inside it. */
    translateErrors: (subtree: unknown): Record<string, string> =>
      Object.fromEntries(
        Object.entries(messagesByPath(subtree)).map(([path, code]) => [path, textOf(code)]),
      ),
  };
}
