import { describe, expect, it } from 'vitest';

import robots from '@/app/robots';

describe('robots metadata route', () => {
  it('allows public crawling, blocks private and auth routes across locales, and links sitemap', () => {
    const result = robots();

    expect(result.sitemap).toMatch(/\/sitemap\.xml$/);
    expect(result.rules).toMatchObject({
      userAgent: '*',
      allow: '/',
    });

    const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules;
    expect(rules?.disallow).toEqual(
      expect.arrayContaining([
        '/api/',
        '/en/websites',
        '/de/websites',
        '/en/bookings',
        '/de/bookings',
        '/en/profile',
        '/de/profile',
        '/en/sign-in',
        '/de/sign-in',
        '/en/forgot-password',
        '/de/forgot-password',
        '/en/reset-password',
        '/de/reset-password',
        '/en/accept-invitation',
        '/de/accept-invitation',
        '/en/email-verified',
        '/de/email-verified',
      ]),
    );
  });
});
