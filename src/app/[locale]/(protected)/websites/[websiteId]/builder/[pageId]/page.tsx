import { Suspense } from 'react';

import type { Metadata } from 'next';

import { getBookingQueries } from '@modules/booking';
import { BuilderEditor, loadEditorSession } from '@modules/builder';
import { getComponentPlatformQueries } from '@modules/component-platform';
import { dataSourceQueries } from '@modules/data-sources';
import { releaseRoutes } from '@modules/release/client';
import { loadWebsite, themeToCssVariables } from '@modules/website';

import { BuilderEditorSkeleton } from '@components/skeletons/builder-editor-skeleton';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildPrivateMetadata } from '@lib/seo';
import { normalizeUuid } from '@lib/utils';

import { orFail } from '@/app/_lib/or-fail';
import { requireWebsiteAccess } from '@/app/_lib/website-access';

interface RouteProps {
  readonly params: Promise<{ locale: string; websiteId: string; pageId: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { locale: rawLocale, websiteId: rawWebsiteId, pageId: rawPageId } = await params;
  const websiteId = normalizeUuid(rawWebsiteId) ?? rawWebsiteId;
  const pageId = normalizeUuid(rawPageId) ?? rawPageId;
  const [t, result] = await Promise.all([
    getTranslations({ locale: requireLocale(rawLocale), namespace: 'builder' }),
    loadEditorSession(websiteId, pageId),
  ]);
  return buildPrivateMetadata(
    result.match(
      (session) => t('metadata.title', { pageTitle: session.page.title }),
      () => t('metadata.fallbackTitle'),
    ),
  );
}

async function BuilderEditorContent({ params, searchParams }: RouteProps) {
  const { locale: rawLocale, websiteId: rawWebsiteId, pageId: rawPageId } = await params;
  const websiteId = normalizeUuid(rawWebsiteId) ?? rawWebsiteId;
  const pageId = normalizeUuid(rawPageId) ?? rawPageId;
  const [, website, query] = await Promise.all([
    requireWebsiteAccess(websiteId),
    orFail(loadWebsite(websiteId)),
    searchParams,
  ]);

  return (
    <BuilderEditor
      locale={requireLocale(rawLocale)}
      websiteId={websiteId}
      pageId={pageId}
      searchParams={query}
      choices={{
        listCompatibleDatasets: dataSourceQueries.listCompatibleDatasets,
        listContentCategories: getComponentPlatformQueries().listContentCategories,
        getBookingChoices: {
          execute: () => getBookingQueries().getBookingChoices.execute({ websiteId }),
        },
      }}
      themeStyle={themeToCssVariables(website.theme)}
      publicSiteHref={(pagePath) => releaseRoutes.publicSite(website.slug, pagePath)}
    />
  );
}

export default function BuilderPage(props: RouteProps) {
  return (
    <Suspense fallback={<BuilderEditorSkeleton />}>
      <BuilderEditorContent {...props} />
    </Suspense>
  );
}
