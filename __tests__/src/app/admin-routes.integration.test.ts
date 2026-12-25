/**
 * Every page of the protected area, rendered by its own route module on a migrated database that
 * holds the reference city: the page, its loaders, queries and read adapters together. A new page
 * is picked up by its file; one with a new parameter needs a value in `params`.
 * Run with `npm run test:integration`.
 */
import { randomUUID } from 'node:crypto';
import { globSync } from 'node:fs';
import { resolve } from 'node:path';

import { createElement } from 'react';
import type { ReactNode } from 'react';

import { createTranslator } from 'next-intl';
import { prerender } from 'react-dom/static';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { I18nClientProvider } from '@components/providers/i18n-client-provider';

import enMessages from '@i18n/locales/en';

import { db, disconnectDb } from '@lib/db';

import manifest from '../../../data/seeds/wuerzburg.json';
import { WUERZBURG_WEBSITE_ID } from '../../../prisma/seed/wuerzburg-manifest';
import { seedWuerzburgInTransaction } from '../../../prisma/seed/wuerzburg-persistence';
import { expectNoViolations } from '../support/a11y';

const request = vi.hoisted(() => {
  process.env['AUTH_ENABLED'] = 'false';
  process.env['AUTH_DEV_ACTOR_ROLE'] = 'platform_admin';
  return { headers: new Headers() };
});

vi.mock('next/headers', () => ({
  headers: () => Promise.resolve(request.headers),
  cookies: () => Promise.resolve({ get: () => undefined, getAll: () => [] }),
}));
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  connection: () => Promise.resolve(),
}));
vi.mock('next/cache', () => ({
  unstable_cache: (read: unknown) => read,
  cacheLife: () => undefined,
  cacheTag: () => undefined,
  revalidateTag: () => undefined,
  revalidatePath: () => undefined,
  updateTag: () => undefined,
  refresh: () => undefined,
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => '/en',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ locale: 'en' }),
}));
// Imported per call: the catalog itself loads modules that import `@i18n/server`.
vi.mock('@i18n/server', () => ({
  getLocale: () => Promise.resolve('en'),
  getTimeZone: () => Promise.resolve('Europe/Berlin'),
  getNow: () => Promise.resolve(new Date()),
  getMessages: async () => (await import('@i18n/locales/en')).default,
  getTranslations: async (scope: string | { namespace: string }) => {
    const { default: messages } = await import('@i18n/locales/en');
    return createTranslator({
      locale: 'en',
      messages,
      namespace: (typeof scope === 'string' ? scope : scope.namespace) as 'app',
      timeZone: 'Europe/Berlin',
    });
  },
  getAppFormatters: async () =>
    (await import('@i18n/formatters')).createAppFormatters('en', 'Europe/Berlin'),
  requireLocale: (locale: string) => locale,
  setRequestLocale: () => undefined,
  revalidateLocalizedPath: () => undefined,
}));

interface RouteProps {
  readonly params: Promise<Record<string, string>>;
  readonly searchParams: Promise<Record<string, string>>;
}
interface PageModule {
  readonly default: (props: RouteProps) => ReactNode;
  readonly generateMetadata: (props: RouteProps) => Promise<object>;
}

const PAGES = globSync('src/app/[[]locale[]]/(protected)/**/page.tsx')
  .map((file) => file.replaceAll('\\', '/'))
  .sort();
/**
 * Not for this actor, so they answer as if they did not exist: accounts need sign-in, which is off
 * here, and taking over bookings is a permission only employees have.
 */
const REFUSED = /\/(?:profile|users|users\/invite|me\/open|me\/preferences)\/page\.tsx$/;

const CITY = WUERZBURG_WEBSITE_ID;
const DEV_EMPLOYEE_ID = randomUUID();
const SECOND_LOCATION_ID = randomUUID();
const EMPTY_SITE = randomUUID();
/** One real id per route parameter; the rest is read from the database. */
const params: Record<string, string> = {
  locale: 'en',
  websiteId: CITY,
};

async function renderRoute(
  file: string,
  websiteId: string,
  tenant = websiteId,
): Promise<HTMLElement> {
  const page = (await import(resolve(file))) as PageModule;
  request.headers = new Headers(file.includes('[websiteId]') ? { 'x-civo-tenant': tenant } : {});
  const props = {
    params: Promise.resolve({ ...params, websiteId }),
    searchParams: Promise.resolve({}),
  };
  // An error inside a Suspense boundary would otherwise only show as its fallback.
  const errors: unknown[] = [];
  const { prelude } = await prerender(
    createElement(I18nClientProvider, {
      locale: 'en',
      messages: { app: enMessages.app },
      timeZone: 'UTC',
      isDevelopment: false,
      children: createElement(page.default, props),
    }),
    {
      onError: (error) => {
        errors.push(error);
      },
      progressiveChunkSize: Number.POSITIVE_INFINITY,
    },
  );
  if (errors.length > 0) {
    throw errors[0];
  }
  expect(await page.generateMetadata(props)).toHaveProperty('title');
  document.body.innerHTML = await new Response(prelude as ReadableStream).text();
  return document.body;
}

beforeAll(async () => {
  await db.transaction((tx) =>
    seedWuerzburgInTransaction(tx, manifest, { hasAuthAccounts: false }),
  );

  const site = { websiteId: CITY };
  const {
    BookableResource,
    BookingLocation,
    BookableService,
    DataSource,
    Dataset,
    Page,
    SavedMap,
    Website,
    WebsiteRelease,
  } = db.orm.public;
  const template = await BookableResource.where({ ...site, type: 'employee' }).first();
  if (template === null) {
    throw new Error('The reference city has no employee.');
  }
  await BookableResource.create({
    ...template,
    id: DEV_EMPLOYEE_ID,
    name: 'Dev Employee',
    assignedActorId: 'dev-actor-not-a-real-user',
  });
  await Website.create({
    id: EMPTY_SITE,
    tenantId: EMPTY_SITE,
    name: 'Empty town',
    slug: `it-empty-${EMPTY_SITE.slice(0, 8)}`,
    templateKey: 'civic',
  });

  // With one location the lists lead straight to it, so the city gets a second one.
  const hall = await BookingLocation.where({ id: template.locationId }).first();
  await BookingLocation.create({ ...hall, id: SECOND_LOCATION_ID, name: 'Second hall' } as never);

  const source = await DataSource.create({
    websiteId: CITY,
    name: 'Route test source',
    kind: 'REST',
    config: { baseUrl: 'https://api.example.com/v1', path: '/events', authMode: 'NONE' },
  } as never);
  const [page, room, service, release] = await Promise.all([
    Page.where(site).select('id').first(),
    BookableResource.where({ ...site, type: 'room' })
      .select('id')
      .first(),
    BookableService.where(site).select('id').first(),
    WebsiteRelease.where(site).select('id').first(),
  ]);
  const sourceId = (source as { id: string }).id;
  const dataset = await Dataset.create({
    dataSourceId: sourceId,
    name: 'Route test dataset',
    slug: 'route-test',
    canonicalKind: 'Event',
  });
  const map = await SavedMap.create({
    websiteId: CITY,
    name: 'Route test map',
    settings: {
      pointStyle: 'circles',
      interaction: 'details',
      showFilters: true,
      showLegend: true,
      height: 'standard',
      isPublic: false,
      layers: [],
      locations: [{ id: 'hall', label: 'Town hall', longitude: 9.93, latitude: 49.79 }],
      initialBounds: [9.8, 49.7, 10.1, 49.9],
      featureLimit: 100,
    },
  });
  Object.assign(params, {
    pageId: page?.id,
    datasetId: (dataset as { id: string }).id,
    sourceId,
    serviceId: service?.id,
    locationId: template.locationId,
    resourceId: room?.id,
    employeeId: template.id,
    releaseId: release?.id,
    mapId: (map as { id: string }).id,
  });
}, 120_000);

afterAll(async () => {
  await db.orm.public.DataSource.where({ id: params['sourceId'] ?? '' }).deleteAndCount();
  await db.orm.public.SavedMap.where({ id: params['mapId'] ?? '' }).deleteAndCount();
  await db.orm.public.BookableResource.where({ id: DEV_EMPLOYEE_ID }).deleteAndCount();
  await db.orm.public.BookingLocation.where({ id: SECOND_LOCATION_ID }).deleteAndCount();
  await db.orm.public.Website.where({ id: EMPTY_SITE }).deleteAndCount();
  await disconnectDb();
});

describe('the protected area', { timeout: 60_000 }, () => {
  it.each(PAGES.filter((file) => !REFUSED.test(file)))('%s shows the city', async (file) => {
    const body = await renderRoute(file, CITY);

    expect(body.textContent.length).toBeGreaterThan(0);
    await expectNoViolations(body);
  });

  // Nothing set up yet: every list, tile and form in its first state.
  const ONLY_SITE = /^[^[]*\[locale\][^[]*\[websiteId\][^[]*$/;
  it.each(PAGES.filter((file) => ONLY_SITE.test(file) && !REFUSED.test(file)))(
    '%s shows a new website',
    async (file) => {
      const body = await renderRoute(file, EMPTY_SITE);

      expect(body.textContent).not.toContain('Würzburg');
      await expectNoViolations(body);
    },
  );

  it.each(PAGES.filter((file) => REFUSED.test(file)))('%s is refused', async (file) => {
    await expect(renderRoute(file, CITY)).rejects.toMatchObject({
      digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
    });
  });

  it('never shows one website under the scope of another', async () => {
    const settings = PAGES.find((file) => file.endsWith('/settings/page.tsx')) ?? '';

    await expect(renderRoute(settings, CITY, EMPTY_SITE)).rejects.toMatchObject({
      digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
    });
  });
});
