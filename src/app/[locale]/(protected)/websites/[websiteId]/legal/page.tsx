import { Suspense } from 'react';

import type { Metadata } from 'next';

import { notFound } from 'next/navigation';

import { LegalAdministration } from '@modules/legal';
import { loadWebsite } from '@modules/website';

import { AdminPage, AdminPageHeader } from '@components/layout/admin-page';
import { WebsiteSettingsSkeleton } from '@components/skeletons/website-settings-skeleton';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildPrivateMetadata } from '@lib/seo';

import { orFail } from '@/app/_lib/or-fail';
import { requireWebsiteAccess } from '@/app/_lib/website-access';

interface RouteProps {
  readonly params: Promise<{ locale: string; websiteId: string }>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'legal' });
  return buildPrivateMetadata(t('admin.title'));
}

async function LegalContent({ params }: RouteProps) {
  const { locale: rawLocale, websiteId } = await params;
  const locale = requireLocale(rawLocale);
  const [t, access, website] = await Promise.all([
    getTranslations({ locale, namespace: 'legal' }),
    requireWebsiteAccess(websiteId),
    orFail(loadWebsite(websiteId)),
  ]);
  if (!access.may('website.read')) {
    notFound();
  }

  return (
    <AdminPage>
      <AdminPageHeader title={t('admin.title')} description={t('admin.description')} />
      <LegalAdministration
        locale={locale}
        websiteId={websiteId}
        websiteName={website.name}
        canEdit={access.may('website.update')}
      />
    </AdminPage>
  );
}

export default function LegalPage(props: RouteProps) {
  return (
    <Suspense fallback={<WebsiteSettingsSkeleton />}>
      <LegalContent {...props} />
    </Suspense>
  );
}
