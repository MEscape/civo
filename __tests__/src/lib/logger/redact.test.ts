import { describe, expect, it } from 'vitest';

import { redact } from '@lib/logger/redact';

describe('redact', () => {
  it('describes an object that cannot be printed instead of throwing', () => {
    class Hostile {
      toString(): string {
        throw new Error('no text for you');
      }
    }

    expect(redact({ value: new Hostile(), note: 'kept' })).toEqual({
      value: '[Unprintable]',
      note: 'kept',
    });
  });
});
