import type { ReactNode } from 'react';

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SnapshotLegal } from '@modules/legal';

import { unexpectedError } from '@lib/errors';
import { err, errAsync, ok, okAsync } from '@lib/result';

import PublishedSitePage, {
  generateMetadata,
} from '@/app/[locale]/(public)/s/[siteSlug]/[[...path]]/page';

import { resolveServerComponents } from '../../../../../../support/server-components';

const routeState = vi.hoisted(() => ({
  getPublicWebsiteBySlug: vi.fn(),
  getPublishedSnapshot: vi.fn(),
  restoreStoredPageConfig: vi.fn(),
  findBookingPagePath: vi.fn(),
  restoreStoredLegalSnapshot: vi.fn(),
  redirect: vi.fn(),
  lastRenderContext: null as Record<string, unknown> | null,
  lastConsentConfig: null as Record<string, unknown> | null,
}));

vi.mock('next/server', () => ({
  connection: async () => undefined,
}));

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  notFound: () => {
    throw new Error('not-found');
  },
}));

vi.mock('@i18n', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  redirect: routeState.redirect,
}));

vi.mock('@i18n/server', () => ({
  getTranslations: async () => (key: string) => key,
  getLocale: async () => 'de',
}));

vi.mock('@modules/website', () => ({
  getWebsiteQueries: () => ({
    getPublicWebsiteBySlug: { execute: routeState.getPublicWebsiteBySlug },
  }),
  restoreStoredWebsiteTheme: () => ({}),
  ThemeProvider: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('@modules/release', () => ({
  getReleaseQueries: () => ({
    getPublishedSnapshot: { execute: routeState.getPublishedSnapshot },
  }),
}));

vi.mock('@modules/release/client', () => ({
  releaseRoutes: {
    publicSite: (slug: string, path?: string) => (path ? `/s/${slug}/${path}` : `/s/${slug}`),
  },
}));

vi.mock('@modules/builder', () => ({
  restoreStoredPageConfig: routeState.restoreStoredPageConfig,
  findBookingPagePath: routeState.findBookingPagePath,
}));

vi.mock('@modules/component-platform', () => ({
  renderPublishedSitePage: (
    _children: unknown,
    opts: { websiteId: string; externalMapsEnabled?: boolean },
  ) => {
    routeState.lastRenderContext = opts;
    return <div data-testid="published-page-content">{opts.websiteId}</div>;
  },
}));

vi.mock('@modules/map', () => ({
  restorePublishedMaps: () => [],
}));

vi.mock('@modules/booking/client', () => ({
  BOOKING_MANAGE_PARAM: 'manage',
  BOOKING_SECTION_ANCHOR: 'booking',
}));

vi.mock('@modules/legal', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const makeDoc = (
    kind: 'privacy' | 'legal-notice' | 'accessibility' | 'cookie-policy' | 'terms',
    title: string,
  ) => ({
    kind,
    title,
    summary: `${title} summary`,
    scopeLabel: 'Stadt Würzburg (DE-BY)',
    generatedAtIso: '2026-01-01T00:00:00.000Z',
    sections: [{ id: 's1', heading: 'Sec 1', paragraphs: ['Text'] }],
  });
  const docs = {
    privacy: makeDoc('privacy', 'Datenschutzerklärung'),
    'legal-notice': makeDoc('legal-notice', 'Impressum'),
    accessibility: makeDoc('accessibility', 'Barrierefreiheit'),
    'cookie-policy': makeDoc('cookie-policy', 'Cookie-Richtlinie'),
    terms: makeDoc('terms', 'Nutzungsbedingungen'),
  };
  return {
    resolvePublicLegalDocumentKind: actual['resolvePublicLegalDocumentKind'],
    composePublishedLegalDocument: async (_snapshot: SnapshotLegal, kind: keyof typeof docs) =>
      docs[kind],
    restoreStoredLegalSnapshot: routeState.restoreStoredLegalSnapshot,
    PublicLegalDocumentView: ({
      siteName,
      document,
      showConsentPreferences,
    }: {
      siteName: string;
      document: { kind: string; title: string; summary: string };
      showConsentPreferences?: boolean;
    }) => (
      <article data-testid="public-legal-doc">
        <h1>{document.title}</h1>
        <p>{siteName}</p>
        {document.kind === 'cookie-policy' && showConsentPreferences && (
          <div id="cookie-settings" data-testid="site-cookie-prefs" />
        )}
      </article>
    ),
    PublicSiteLegalFooter: ({ siteSlug }: { siteSlug: string }) => (
      <footer data-testid="public-legal-footer">{siteSlug}</footer>
    ),
  };
});

vi.mock('@modules/legal/client', () => ({
  legalRoutes: {
    publicDocument: (slug: string, kind: string) => `/s/${slug}/${kind}`,
  },
}));

vi.mock('@components/brand/powered-by', () => ({
  PoweredBy: ({ label }: { label: string }) => <div data-testid="powered-by">{label}</div>,
}));

vi.mock('@components/providers/cookie-consent-provider', () => ({
  CookieConsentProvider: ({
    config,
    children,
  }: {
    config: Record<string, unknown>;
    children: ReactNode;
  }) => {
    routeState.lastConsentConfig = config;
    return <div data-testid="consent-provider">{children}</div>;
  },
}));

vi.mock('@components/shared/cookie-consent.client', () => ({
  CookieConsentBanner: ({ preferencesHref }: { preferencesHref: string }) => (
    <div data-testid="site-cookie-banner">{preferencesHref}</div>
  ),
  CookieConsentPreferencesManager: () => <div data-testid="site-cookie-prefs" />,
}));

function makeSnapshotLegal(
  requiresConsentBanner: boolean,
  externalMapsEnabled = false,
): SnapshotLegal {
  return {
    version: 1,
    consentConfig: {
      requiresConsentBanner,
      consentVersionHash: 'v1-test',
      categories: [],
    },
    documentContext: {
      profile: { externalMapsEnabled },
    } as SnapshotLegal['documentContext'],
  } as unknown as SnapshotLegal;
}

function setupSiteMocks(requiresConsentBanner: boolean) {
  routeState.getPublicWebsiteBySlug.mockReturnValue(
    okAsync({ id: 'site-wue', name: 'Stadt Würzburg', slug: 'wuerzburg' }),
  );
  routeState.getPublishedSnapshot.mockReturnValue(
    okAsync({
      website: { id: 'site-wue', name: 'Stadt Würzburg', description: 'Rathausportal' },
      theme: null,
      maps: null,
      legal: { version: 1 },
      pages: [
        { pageId: 'home', path: '', title: 'Startseite', config: {} },
        { pageId: 'book', path: 'termine', title: 'Termine', config: {} },
      ],
    }),
  );
  routeState.restoreStoredPageConfig.mockReturnValue(okAsync({ children: [] }));
  routeState.restoreStoredLegalSnapshot.mockReturnValue(
    ok(makeSnapshotLegal(requiresConsentBanner)),
  );
  routeState.findBookingPagePath.mockReturnValue('termine');
}

describe('public published site [[...path]] route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders a published site page, legal footer, consent banner, and page metadata', async () => {
    setupSiteMocks(true);

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: 'de', siteSlug: 'wue-page' }),
      searchParams: Promise.resolve({}),
    });
    expect(metadata).toMatchObject({ title: { absolute: 'Startseite | Stadt Würzburg' } });

    render(
      await resolveServerComponents(
        PublishedSitePage({
          params: Promise.resolve({ locale: 'de', siteSlug: 'wue-page' }),
          searchParams: Promise.resolve({}),
        }),
      ),
    );

    expect(screen.getByTestId('published-page-content')).toHaveTextContent('site-wue');
    expect(screen.getByTestId('public-legal-footer')).toHaveTextContent('wue-page');
    expect(screen.getByTestId('site-cookie-banner')).toHaveTextContent('/s/wue-page/cookie-policy');
    expect(screen.getByTestId('powered-by')).toBeInTheDocument();
    expect(routeState.lastConsentConfig).toMatchObject({ scopeKey: 'site:site-wue' });
    expect(routeState.lastRenderContext).toMatchObject({ externalMapsEnabled: false });
  });

  it('redirects booking management references to the page hosting the booking widget', async () => {
    setupSiteMocks(false);

    render(
      await resolveServerComponents(
        PublishedSitePage({
          params: Promise.resolve({ locale: 'de', siteSlug: 'wue-booking' }),
          searchParams: Promise.resolve({ manage: 'REF-123' }),
        }),
      ),
    );

    expect(routeState.redirect).toHaveBeenCalledWith({
      href: '/s/wue-booking/termine?manage=REF-123#booking',
      locale: 'de',
    });
  });

  it('resolves statutory legal subpaths and renders CookieConsentPreferencesManager on cookie-policy', async () => {
    setupSiteMocks(true);

    const metadata = await generateMetadata({
      params: Promise.resolve({
        locale: 'de',
        siteSlug: 'wue-legal',
        path: ['cookie-policy'],
      }),
      searchParams: Promise.resolve({}),
    });
    expect(metadata).toMatchObject({
      title: { absolute: 'Cookie-Richtlinie | Stadt Würzburg' },
      alternates: {
        languages: expect.objectContaining({
          de: expect.stringContaining('/de/s/wue-legal/cookie-policy'),
          en: expect.stringContaining('/en/s/wue-legal/cookie-policy'),
          'x-default': expect.any(String),
        }),
      },
    });

    const rendered = render(
      await resolveServerComponents(
        PublishedSitePage({
          params: Promise.resolve({
            locale: 'de',
            siteSlug: 'wue-legal',
            path: ['Cookie-Policy'],
          }),
          searchParams: Promise.resolve({}),
        }),
      ),
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cookie-Richtlinie');
    expect(screen.getByTestId('site-cookie-prefs')).toBeInTheDocument();
    expect(rendered.container.querySelector('#cookie-settings')).not.toBeNull();
  });

  it('prioritizes dynamic SnapshotLegal documents over any manual builder page with a legal subpath', async () => {
    routeState.getPublicWebsiteBySlug.mockReturnValue(
      okAsync({ id: 'site-wue', name: 'Stadt Würzburg', slug: 'wuerzburg' }),
    );
    routeState.getPublishedSnapshot.mockReturnValue(
      okAsync({
        website: { id: 'site-wue', name: 'Stadt Würzburg', description: 'Rathausportal' },
        theme: null,
        maps: null,
        legal: { version: 1 },
        pages: [
          { pageId: 'manual-imprint', path: 'legal-notice', title: 'Manual Imprint', config: {} },
        ],
      }),
    );
    routeState.restoreStoredLegalSnapshot.mockReturnValue(ok(makeSnapshotLegal(false)));

    render(
      await resolveServerComponents(
        PublishedSitePage({
          params: Promise.resolve({
            locale: 'de',
            siteSlug: 'wue-priority',
            path: ['legal-notice'],
          }),
          searchParams: Promise.resolve({}),
        }),
      ),
    );

    expect(screen.getByTestId('public-legal-doc')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Impressum');
    expect(screen.queryByTestId('published-page-content')).not.toBeInTheDocument();
  });

  it('fails closed on corrupted or missing legal snapshot and returns notFound when release is missing', async () => {
    setupSiteMocks(false);
    routeState.restoreStoredLegalSnapshot.mockReturnValueOnce(
      err(unexpectedError('legal.snapshot_invalid', 'corrupted')),
    );

    await expect(
      PublishedSitePage({
        params: Promise.resolve({
          locale: 'de',
          siteSlug: 'wue-corrupted',
          path: ['legal-notice'],
        }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow('legal.snapshot_invalid');

    routeState.getPublishedSnapshot.mockReturnValueOnce(
      errAsync({ kind: 'not_found', code: 'release.not_found', message: 'missing' }),
    );
    await expect(
      PublishedSitePage({
        params: Promise.resolve({ locale: 'de', siteSlug: 'wue-absent' }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow('not-found');
  });
});
