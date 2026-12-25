import { describe, expect, it } from 'vitest';

import { checkOutboundUrl, isPublicAddress } from '@modules/data-sources/domain/rules/outbound-url';

const reasonOf = (url: string) => {
  const decision = checkOutboundUrl(url);
  return decision.isAllowed ? 'allowed' : decision.reason;
};

describe('checkOutboundUrl', () => {
  it.each([
    'https://data.example.org/v1?limit=5',
    'http://93.184.216.34/feed',
    'https://[2606:4700::1111]/feed',
    'https://localhost.example.org/',
    'https://100.128.0.1/',
    'https://172.32.0.1/',
  ])('allows %s', (url) => {
    expect(reasonOf(url)).toBe('allowed');
  });

  it.each([
    ['not a url', 'invalid_url'],
    ['ftp://data.example.org/', 'scheme_not_allowed'],
    ['file:///etc/passwd', 'scheme_not_allowed'],
    ['https://user@data.example.org/', 'credentials_not_allowed'],
    ['https://:secret@data.example.org/', 'credentials_not_allowed'],
  ])('refuses %s as %s', (url, reason) => {
    expect(reasonOf(url)).toBe(reason);
  });

  it.each([
    'http://localhost/',
    'http://LOCALHOST./',
    'http://printer.local/',
    'http://metadata.google.internal/',
    'http://app.localhost/',
    'http://0.0.0.0/',
    'http://10.1.2.3/',
    'http://100.64.0.1/',
    'http://127.0.0.1:8080/',
    'http://169.254.169.254/latest/meta-data',
    'http://172.31.255.255/',
    'http://192.168.1.1/',
    'http://198.19.0.1/',
    'http://224.0.0.1/',
    'http://255.255.255.255/',
    // Other spellings of 127.0.0.1.
    'http://2130706433/',
    'http://0x7f.1/',
    'http://0177.0.0.1/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:7f00:1]/',
    'http://[fe80::1]/',
    'http://[fd00::1]/',
    'http://[2001:db8::1]/',
  ])('refuses %s, which is not on the public internet', (url) => {
    expect(reasonOf(url)).toBe('address_not_allowed');
  });
});

/** What DNS answered, checked again so that a public name cannot point inside. */
describe('isPublicAddress', () => {
  it.each(['93.184.216.34', '2606:4700::1111', '[2606:4700::1111]', '::ffff:93.184.216.34'])(
    'accepts %s',
    (address) => {
      expect(isPublicAddress(address)).toBe(true);
    },
  );

  it.each([
    '127.0.0.1',
    '10.0.0.1',
    '::ffff:10.0.0.1',
    '::FFFF:A00:1',
    '::1',
    '::',
    'fe80::1',
    '2001:0db8:0:0::1',
  ])('refuses %s', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
});
