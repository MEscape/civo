import { describe, expect, it } from 'vitest';

import { trustedProxyEntry } from '@lib/config/env-primitives';

const isAccepted = (entry: string) => trustedProxyEntry.safeParse(entry).success;

describe('trustedProxyEntry', () => {
  it.each(['203.0.113.7', '10.0.0.0/8', '2001:db8::1', '2001:db8::/32', '::ffff:10.0.0.1'])(
    'accepts %s',
    (entry) => {
      expect(isAccepted(entry)).toBe(true);
    },
  );

  it.each(['', 'proxy.example.org', '10.0.0.0/33', '10.0.0.256', '2001:db8::/129'])(
    'refuses %j, which is no address or range',
    (entry) => {
      expect(isAccepted(entry)).toBe(false);
    },
  );

  // Hops are compared as plain IPv4, so such a range would silently trust nobody.
  it.each([
    '::ffff:10.0.0.0/104',
    '::FFFF:a00:0/104',
    '0:0:0:0:0:ffff:10.0.0.0/104',
    '0:0:0:0:0:ffff:a00:0/104',
  ])('refuses the IPv4-mapped range %s in every spelling', (entry) => {
    expect(isAccepted(entry)).toBe(false);
  });
});
