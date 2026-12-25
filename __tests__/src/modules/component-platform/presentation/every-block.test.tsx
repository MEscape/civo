import type { ReactNode } from 'react';

import { screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import { prerender } from 'react-dom/static';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { COMPONENT_DEFINITIONS } from '@modules/component-platform/domain/components/component-definitions';
import { getContentDefinition } from '@modules/component-platform/domain/content/content-definitions';
import type { ContentKind } from '@modules/component-platform/domain/content/content-definitions';
import type { RenderContext } from '@modules/component-platform/domain/models/render-context';
import type { RenderableNode } from '@modules/component-platform/domain/models/renderable-node';
import { createPageRenderer } from '@modules/component-platform/presentation/components/page-renderer/create-page-renderer';
import type { LoadContent } from '@modules/component-platform/presentation/components/page-renderer/load-content';
import { PublishedSitePage } from '@modules/component-platform/presentation/components/page-renderer/published-site-page';

import { I18nClientProvider } from '@components/providers/i18n-client-provider';

import enMessages from '@i18n/locales/en';

import { infrastructureError } from '@lib/errors';
import { err, ok } from '@lib/result';

import { expectNoViolations } from '../../../support/a11y';

// Imported per call: the catalog itself loads modules that import `@i18n/server`.
vi.mock('@i18n/server', () => ({
  getLocale: () => Promise.resolve('en'),
  getTimeZone: () => Promise.resolve('UTC'),
  getTranslations: async (namespace: 'componentPlatform') => {
    const { default: messages } = await import('@i18n/locales/en');
    return createTranslator({ locale: 'en', messages, namespace, timeZone: 'UTC' });
  },
  getAppFormatters: async () => {
    const { createAppFormatters } = await import('@i18n/formatters');
    return createAppFormatters('en', 'UTC');
  },
}));

const NOW = '2030-06-03T08:00:00.000Z';
const PUBLISHED: RenderContext = { websiteId: 'city', mode: 'published' };
const DRAFT: RenderContext = { websiteId: 'city', mode: 'draft' };

type Records = (kind: ContentKind) => readonly unknown[];

/** Every field a sample of the kind fills. */
const complete: Records = (kind) => getContentDefinition(kind).sample(NOW);

/** Only what the contract demands, as from a source that fills nothing else. */
const sparse: Records = (kind) => {
  const { requiredFieldNames, sample, parse } = getContentDefinition(kind);
  return sample(NOW).map((record) =>
    parse(
      Object.fromEntries(
        Object.entries(record).filter(([field]) => requiredFieldNames.includes(field)),
      ),
    )._unsafeUnwrap(),
  );
};

const live =
  (records: Records): LoadContent =>
  ({ kind }) =>
    Promise.resolve(
      ok({
        items: records(kind),
        origin: { kind: 'live', sources: [], rejected: 0 } as const,
        isTruncated: false,
        maxWindowRecords: null,
      }) as never,
    );
const failing: LoadContent = () =>
  Promise.resolve(err(infrastructureError('source.failed', 'secret host 10.0.0.1 refused')));

const rendererOf = (loadContent: LoadContent) =>
  createPageRenderer({
    loadContent,
    mapSection: ({ heading }) => <section aria-label="map">{heading}</section>,
    bookingSection: () => <section aria-label="booking" />,
    mediaUrl: (websiteId, assetId) => `https://files.example/${websiteId}/${assetId}`,
  });

/** The page as the server sends it: what a visitor without JavaScript sees. */
async function show(content: ReactNode): Promise<HTMLElement> {
  const { prelude } = await prerender(
    <I18nClientProvider
      locale="en"
      timeZone="UTC"
      messages={{ componentPlatform: enMessages.componentPlatform }}
      isDevelopment={false}
    >
      {content}
    </I18nClientProvider>,
  );
  document.body.innerHTML = await new Response(prelude as ReadableStream).text();
  return document.body;
}

const node = (type: string, props: Record<string, unknown> = {}): RenderableNode => ({
  id: `node-${type}`,
  type,
  props,
});

const CONTENT_TYPES = Object.values(COMPONENT_DEFINITIONS).flatMap(({ type, dataBinding }) =>
  dataBinding !== null || type === 'newsAndEventsSplit' || type === 'dashboardGrid' ? [type] : [],
);
const HEADING = 'Our town';
const UNAVAILABLE = enMessages.componentPlatform.render.sectionUnavailable;
const BROKEN_TEXT = /undefined|\bnull\b|NaN|Invalid Date|\[object|componentPlatform\./;

beforeEach(() => {
  vi.setSystemTime(new Date(NOW));
});

describe('every block that shows records', () => {
  it.each(CONTENT_TYPES)('%s shows complete records', async (type) => {
    const page = await show(
      rendererOf(live(complete))([node(type, { heading: HEADING, datasetId: 'd' })], PUBLISHED),
    );

    expect(
      screen.getByRole('heading', { level: 2, name: new RegExp(`^${HEADING}`) }),
    ).toBeInTheDocument();
    expect(page).not.toHaveTextContent(UNAVAILABLE);
    expect(page.textContent).not.toMatch(BROKEN_TEXT);
    await expectNoViolations(page);
  });

  it.each(CONTENT_TYPES)('%s shows records that hold only what is required', async (type) => {
    const page = await show(
      rendererOf(live(sparse))([node(type, { heading: HEADING, datasetId: 'd' })], PUBLISHED),
    );

    expect(page).not.toHaveTextContent(UNAVAILABLE);
    expect(page.textContent).not.toMatch(BROKEN_TEXT);
    await expectNoViolations(page);
  });

  it.each(CONTENT_TYPES)('%s invents nothing when there are no records', async (type) => {
    const page = await show(
      rendererOf(live(() => []))([node(type, { datasetId: 'd' })], PUBLISHED),
    );

    expect(page).not.toHaveTextContent(/sample|Beispiel|Muster/i);
    expect(page).not.toHaveTextContent(UNAVAILABLE);
    expect(page.textContent).not.toMatch(BROKEN_TEXT);
  });

  it.each(CONTENT_TYPES)(
    '%s says it is unavailable, not why, when its source fails',
    async (type) => {
      const page = await show(rendererOf(failing)([node(type, { datasetId: 'd' })], PUBLISHED));

      expect(page).toHaveTextContent(UNAVAILABLE);
      expect(page).not.toHaveTextContent('10.0.0.1');
    },
  );
});

const ASSET_ID = '3f2b8c1e-5d4a-4f6b-9a7c-0e1d2c3b4a59';
const LINKS = [
  { label: 'Services', href: '/services' },
  { label: 'State portal', href: 'https://portal.example.org/' },
];
const STATIC_BLOCKS: readonly RenderableNode[] = [
  node('hero', { title: HEADING, subtitle: 'By the lake', image: ASSET_ID }),
  node('richText', { heading: 'About', body: 'First paragraph.\n\nSecond paragraph.' }),
  node('accordion', { heading: 'Questions', items: [{ question: 'When?', answer: 'Daily.' }] }),
  node('tabs', {
    tabs: [
      { label: 'Morning', body: 'Open' },
      { label: 'Evening', body: 'Closed' },
    ],
  }),
  node('cardGrid', {
    heading: 'Topics',
    cards: [{ title: 'Parks', description: '<b>Green</b>', href: '/parks' }, { title: 'Pools' }],
  }),
  node('quickLinks', { links: LINKS }),
  node('callToAction', { heading: 'Visit', body: 'Come by', href: '/visit' }),
  node('booking', { heading: 'Appointments' }),
  node('map', { heading: 'Places' }),
];

describe('a page', () => {
  const services = live(complete);
  const showPage = (nodes: readonly RenderableNode[], context: RenderContext = PUBLISHED) =>
    show(<PublishedSitePage nodes={nodes} context={context} renderNodes={rendererOf(services)} />);

  it('shows every static block with its content', async () => {
    const page = await showPage(STATIC_BLOCKS);

    expect(screen.getByRole('heading', { level: 1, name: HEADING })).toBeInTheDocument();
    for (const heading of ['About', 'Questions', 'Topics', 'Visit', 'Appointments']) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'Parks' })).toHaveAttribute('href', '/parks');
    expect(page.querySelector('img')).toHaveAttribute(
      'src',
      `https://files.example/city/${ASSET_ID}`,
    );
    expect(page.textContent).not.toMatch(BROKEN_TEXT);
    await expectNoViolations(page);
  });

  it('leaves out static blocks an editor has not filled', async () => {
    const page = await showPage(
      ['accordion', 'tabs', 'cardGrid', 'quickLinks', 'richText'].map((type) => node(type)),
    );

    expect(page.textContent).toBe('');
  });

  it('puts stored navigation around the main content, even without a site name', async () => {
    const page = await showPage([
      node('quickLinks', { placement: 'footer', links: LINKS }),
      node('richText', { body: 'Text' }),
      { ...node('quickLinks', { placement: 'header', links: LINKS }), id: 'header' },
    ]);

    expect([...page.children].map((element) => element.tagName)).toEqual([
      'HEADER',
      'MAIN',
      'FOOTER',
    ]);
    expect(within(screen.getByRole('main')).queryByRole('link')).not.toBeInTheDocument();
    await expectNoViolations(page);
  });

  it.each(['stack', 'split', 'aside'])('shows the blocks inside a %s section', async (layout) => {
    const page = await showPage([
      {
        ...node('section', { layout, tone: 'muted', density: 'airy' }),
        children: [node('richText', { body: 'One' }), node('callToAction', { heading: 'Two' })],
      },
    ]);

    expect(page).toHaveTextContent('One');
    expect(screen.getByRole('heading', { name: 'Two' })).toBeInTheDocument();
  });

  const LEFTOVERS = [
    node('richText', { body: 'Hidden text', visible: false }),
    node('retiredBlock'),
    node('constructor'),
  ];

  it('drops hidden and unregistered blocks for visitors, including inside split sections', async () => {
    await showPage(LEFTOVERS);

    expect(screen.getByRole('main')).toBeEmptyDOMElement();

    const splitPage = await showPage([
      {
        ...node('section', { layout: 'split' }),
        children: [
          node('richText', { body: 'Visible child' }),
          node('richText', { body: 'Hidden child', visible: false }),
          node('retiredBlock'),
        ],
      },
    ]);

    expect(splitPage).toHaveTextContent('Visible child');
    expect(splitPage).not.toHaveTextContent('Hidden child');
    const grid = splitPage.querySelector('.grid');
    expect(grid?.children).toHaveLength(1);
  });

  it('keeps them on the canvas, hidden ones out of reach', async () => {
    const page = await show(rendererOf(services)(LEFTOVERS, DRAFT));

    expect(page.querySelectorAll('[data-civo-node-id]')).toHaveLength(3);
    expect(page.querySelector('[data-civo-node-type="richText"]')).toHaveAttribute('inert');
    expect(page).toHaveTextContent('retiredBlock');
  });
});
