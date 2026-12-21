import { Suspense } from 'react';

import type { Metadata } from 'next';

import { AuditAdministration } from '@modules/audit';
import { getAuditQueries } from '@modules/auth';
import { websiteRoutes } from '@modules/website/client';

import { AdminPage, AdminPageHeader } from '@components/layout/admin-page';
import { AuditPageSkeleton } from '@components/skeletons/audit-page-skeleton';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildPrivateMetadata } from '@lib/seo';
import { normalizeUuid } from '@lib/utils';

import { auditSubjectResolver } from '@/app/_lib/audit-subjects';
import { requireWebsiteAccess } from '@/app/_lib/website-access';

interface RouteProps {
  readonly params: Promise<{ locale: string; websiteId: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'audit' });
  return buildPrivateMetadata(t('page.title'));
}

async function AuditContent({ params, searchParams }: RouteProps) {
  const { locale: rawLocale, websiteId } = await params;
  const locale = requireLocale(rawLocale);
  const [t, access, query] = await Promise.all([
    getTranslations({ locale, namespace: 'audit' }),
    requireWebsiteAccess(websiteId),
    searchParams,
  ]);

  const canonicalWebsiteId = normalizeUuid(websiteId) ?? websiteId;

  return (
    <AdminPage>
      <AdminPageHeader title={t('page.title')} description={t('page.description')} />
      <AuditAdministration
        locale={locale}
        pathname={websiteRoutes.audit(canonicalWebsiteId)}
        scope={{ kind: 'website', websiteId: canonicalWebsiteId }}
        searchParams={query}
        queries={getAuditQueries()}
        resolveSubjects={auditSubjectResolver(canonicalWebsiteId, access)}
      />
    </AdminPage>
  );
}

export default function AuditPage(props: RouteProps) {
  return (
    <Suspense fallback={<AuditPageSkeleton />}>
      <AuditContent {...props} />
    </Suspense>
  );
}
