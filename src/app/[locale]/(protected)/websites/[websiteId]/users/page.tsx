import { Suspense } from 'react';

import type { Metadata } from 'next';

import { notFound } from 'next/navigation';

import { UsersAdministration, isAuthEnabled } from '@modules/auth';
import { websiteRoutes } from '@modules/website/client';

import { UsersPageSkeleton } from '@components/skeletons/users-page-skeleton';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { buildPrivateMetadata } from '@lib/seo';
import { normalizeUuid } from '@lib/utils';

import { requireWebsiteAccess } from '@/app/_lib/website-access';

interface RouteProps {
  readonly params: Promise<{ locale: string; websiteId: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const locale = requireLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: 'auth' });
  return buildPrivateMetadata(t('users.metadata.title'));
}

async function WebsiteUsersContent({ params, searchParams }: RouteProps) {
  const { locale: rawLocale, websiteId } = await params;
  const [, query] = await Promise.all([requireWebsiteAccess(websiteId), searchParams]);

  const canonicalWebsiteId = normalizeUuid(websiteId) ?? websiteId;

  return (
    <UsersAdministration
      locale={requireLocale(rawLocale)}
      pathname={websiteRoutes.users(canonicalWebsiteId)}
      scope={{
        kind: 'website',
        websiteId: canonicalWebsiteId,
        globalUsersHref: websiteRoutes.platformUsers(),
      }}
      searchParams={query}
    />
  );
}

export default function WebsiteUsersPage(props: RouteProps) {
  if (!isAuthEnabled) {
    notFound();
  }
  return (
    <Suspense fallback={<UsersPageSkeleton />}>
      <WebsiteUsersContent {...props} />
    </Suspense>
  );
}
