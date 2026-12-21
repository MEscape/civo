import { Suspense } from 'react';

import type { Metadata } from 'next';

import { notFound } from 'next/navigation';

import { InviteUserAdministration, isAuthEnabled } from '@modules/auth';
import { websiteRoutes } from '@modules/website/client';

import { InviteUserPageSkeleton } from '@components/skeletons/users-page-skeleton';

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
  return buildPrivateMetadata(t('users.invite.title'));
}

async function WebsiteInviteContent({ params, searchParams }: RouteProps) {
  const { locale, websiteId } = await params;
  const [access, query] = await Promise.all([requireWebsiteAccess(websiteId), searchParams]);
  // Display gate only; the invitation command authorizes `user.manage` independently.
  if (!access.may('user.manage')) {
    notFound();
  }

  const canonicalWebsiteId = normalizeUuid(websiteId) ?? websiteId;

  return (
    <InviteUserAdministration
      locale={requireLocale(locale)}
      scope={{ kind: 'website', websiteId: canonicalWebsiteId }}
      listHref={websiteRoutes.users(canonicalWebsiteId)}
      searchParams={query}
    />
  );
}

export default function WebsiteInvitePage(props: RouteProps) {
  if (!isAuthEnabled) {
    notFound();
  }
  return (
    <Suspense fallback={<InviteUserPageSkeleton />}>
      <WebsiteInviteContent {...props} />
    </Suspense>
  );
}
