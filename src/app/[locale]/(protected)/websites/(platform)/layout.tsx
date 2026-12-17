import { Suspense } from 'react';
import type { ReactNode } from 'react';

import { getAuthQueries, isAuthEnabled } from '@modules/auth';
import { websiteRoutes } from '@modules/website/client';

import { AppNav } from '@components/layout/app-nav';
import { SectionBar } from '@components/layout/layout-primitives';
import { SectionBarSkeleton } from '@components/skeletons/section-bar-skeleton';

import { requireLocale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { orNull } from '@lib/errors/or-null';

interface LayoutProps {
  readonly children: ReactNode;
  readonly params: Promise<{ locale: string }>;
}

/**
 * Top-level navigation across platform screens (websites, global audit log, global users).
 * Each link follows the actor's reach across memberships independently of the selected website.
 */
async function PlatformNav({ params }: Pick<LayoutProps, 'params'>) {
  const locale = requireLocale((await params).locale);
  const queries = getAuthQueries();
  const [t, readable, auditable, managed] = await Promise.all([
    getTranslations({ locale, namespace: 'website' }),
    orNull(queries.listAccessibleWebsites.execute('website.read')),
    orNull(queries.listAccessibleWebsites.execute('audit.read')),
    isAuthEnabled ? orNull(queries.listManageableWebsites.execute()) : null,
  ]);

  const links: Array<{ href: string; label: string; isExact?: boolean }> = [];
  if (readable !== null) {
    links.push({ href: websiteRoutes.list(), label: t('platformNav.websites'), isExact: true });
  }
  if (auditable !== null) {
    links.push({ href: websiteRoutes.platformAudit(), label: t('platformNav.audit') });
  }
  if (managed !== null) {
    links.push({ href: websiteRoutes.platformUsers(), label: t('platformNav.users') });
  }
  if (links.length === 0) {
    return null;
  }

  return (
    <SectionBar>
      <AppNav
        variant="section"
        label={t('platformNav.label')}
        compactLabel={t('platformNav.label')}
        moreLabel={t('nav.more')}
        links={links}
      />
    </SectionBar>
  );
}

export default function PlatformLayout({ children, params }: LayoutProps) {
  return (
    <>
      <Suspense
        fallback={
          <SectionBar>
            <SectionBarSkeleton hasName={false} tabs={3} />
          </SectionBar>
        }
      >
        <PlatformNav params={params} />
      </Suspense>
      {children}
    </>
  );
}
