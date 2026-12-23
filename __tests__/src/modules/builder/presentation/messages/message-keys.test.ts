import { describe, expect, it } from 'vitest';

import {
  CLIENT_ERROR_CODES,
  GENERIC_ERROR_MESSAGE_KEY,
  messageKeyForCode,
} from '@modules/builder/presentation/messages/message-keys';

describe('builder message keys', () => {
  it('maps client network failures to their dedicated translation key', () => {
    expect(messageKeyForCode(CLIENT_ERROR_CODES.networkFailed)).toBe('errors.networkFailed');
  });

  it('falls back to the generic error key for unknown codes', () => {
    expect(messageKeyForCode('unknown.code')).toBe(GENERIC_ERROR_MESSAGE_KEY);
    expect(messageKeyForCode('toString')).toBe(GENERIC_ERROR_MESSAGE_KEY);
  });
});
