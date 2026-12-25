import { describe, expect, it } from 'vitest';

import { parseHop } from '@lib/rate-limit/ip-address';

describe('parseHop', () => {
  it('drops a valid port from either notation', () => {
    expect(parseHop('203.0.113.7:443')).toEqual({ family: 4, canonical: '203.0.113.7' });
    expect(parseHop('[2001:db8::1]:443')?.canonical).toBe(
      '2001:0db8:0000:0000:0000:0000:0000:0001',
    );
    expect(parseHop('[2001:db8::1]')).toEqual(parseHop('2001:db8::1'));
  });

  it.each(['203.0.113.7:0', '203.0.113.7:65536', '[2001:db8::1]:0', '[2001:db8::1]:65536'])(
    'refuses %s, whose port cannot exist',
    (hop) => {
      expect(parseHop(hop)).toBeNull();
    },
  );

  it('refuses IPv4 in brackets', () => {
    expect(parseHop('[203.0.113.7]')).toBeNull();
    expect(parseHop('[203.0.113.7]:443')).toBeNull();
  });
});
