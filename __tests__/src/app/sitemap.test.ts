import { describe, expect, it } from 'vitest';

import sitemap from '@/app/sitemap';

describe('sitemap metadata route', () => {
  it('emits localized legal, privacy, accessibility, cookie policy, and terms routes', () => {
    const entries = sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(entries).toHaveLength(10);
    expect(urls).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/\/en\/privacy$/),
        expect.stringMatching(/\/de\/privacy$/),
        expect.stringMatching(/\/en\/legal-notice$/),
        expect.stringMatching(/\/de\/legal-notice$/),
        expect.stringMatching(/\/en\/accessibility$/),
        expect.stringMatching(/\/de\/accessibility$/),
        expect.stringMatching(/\/en\/cookie-policy$/),
        expect.stringMatching(/\/de\/cookie-policy$/),
        expect.stringMatching(/\/en\/terms$/),
        expect.stringMatching(/\/de\/terms$/),
      ]),
    );
    for (const entry of entries) {
      expect(entry.changeFrequency).toBe('monthly');
      expect(entry.priority).toBe(0.3);
      expect(entry.alternates?.languages).toMatchObject({
        en: expect.stringMatching(/\/en\//),
        de: expect.stringMatching(/\/de\//),
        'x-default': expect.stringMatching(/\/(en|de)\//),
      });
    }
  });
});
