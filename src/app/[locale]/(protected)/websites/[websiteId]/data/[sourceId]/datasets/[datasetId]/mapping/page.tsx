import { Suspense } from 'react';

import type { Metadata } from 'next';

import { notFound } from 'next/navigation';

import { DatasetMappingAdministration } from '@modules/data-sources';

import { DataSourceFormSkeleton } from '@components/skeletons/data-source-form-skeleton';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildPrivateMetadata } from '@lib/seo';

import { requireWebsiteAccess } from '@/app/_lib/website-access';

interface RouteProps {
  readonly params: Promise<{
    locale: string;
    websiteId: string;
    sourceId: string;
    datasetId: string;
  }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'dataSources' });
  return buildPrivateMetadata(t('mapping.title'));
}

async function DatasetMappingContent({ params, searchParams }: RouteProps) {
  const { locale, websiteId, sourceId, datasetId } = await params;
  const [access, query] = await Promise.all([requireWebsiteAccess(websiteId), searchParams]);
  if (!access.may('dataset.map')) {
    notFound();
  }

  return (
    <DatasetMappingAdministration
      locale={requireLocale(locale)}
      websiteId={websiteId}
      sourceId={sourceId}
      datasetId={datasetId}
      step={query['step']}
    />
  );
}

export default function DatasetMappingPage(props: RouteProps) {
  return (
    <Suspense fallback={<DataSourceFormSkeleton steps={2} />}>
      <DatasetMappingContent {...props} />
    </Suspense>
  );
}
