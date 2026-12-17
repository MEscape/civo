import { Suspense } from 'react';

import type { Metadata } from 'next';

import { notFound } from 'next/navigation';

import { MapEditor } from '@modules/map';

import { MapEditorSkeleton } from '@components/skeletons/map-editor-skeleton';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildPrivateMetadata } from '@lib/seo';

import { requireWebsiteAccess } from '@/app/_lib/website-access';

import { mapScreen } from '../map-screen';

interface RouteProps {
  readonly params: Promise<{ locale: string; websiteId: string; mapId: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const t = await getTranslations({
    locale: requireLocale((await params).locale),
    namespace: 'map',
  });
  return buildPrivateMetadata(t('management.editorTitle'));
}

async function MapEditorContent({ params, searchParams }: RouteProps) {
  const { locale, websiteId, mapId } = await params;
  const [access, query] = await Promise.all([requireWebsiteAccess(websiteId), searchParams]);
  if (!access.maySection('maps')) {
    notFound();
  }
  const { builderHref, usage, deleteMap, canEdit, canPublish } = mapScreen(access, websiteId);

  return (
    <MapEditor
      builderHref={builderHref}
      websiteId={websiteId}
      mapId={mapId}
      locale={requireLocale(locale)}
      searchParams={query}
      canEdit={canEdit}
      canPublish={canPublish}
      usage={usage}
      deleteMap={deleteMap}
    />
  );
}

export default function MapEditorPage(props: RouteProps) {
  return (
    <Suspense fallback={<MapEditorSkeleton hasAction />}>
      <MapEditorContent {...props} />
    </Suspense>
  );
}
