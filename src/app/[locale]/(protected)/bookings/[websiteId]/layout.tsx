import { Suspense } from 'react';
import type { ReactNode } from 'react';

import { BookingCoverStrip, BookingWorkspaceNav, loadBookingWorkspaces } from '@modules/booking';
import { websiteRoutes } from '@modules/website/client';

import { SectionBar } from '@components/layout/layout-primitives';
import { SectionBarSkeleton } from '@components/skeletons/section-bar-skeleton';

import { requireLocale } from '@i18n';

import { getWebsiteAccess, requireWebsiteAccess } from '@/app/_lib/website-access';

interface LayoutProps {
  readonly params: Promise<{ locale: string; websiteId: string }>;
  readonly children: ReactNode;
}

async function WorkspaceBar({ params }: Pick<LayoutProps, 'params'>) {
  const { locale, websiteId } = await params;
  const [workspaces, access] = await Promise.all([
    loadBookingWorkspaces(),
    requireWebsiteAccess(websiteId),
  ]);
  const workspace = workspaces.websites.find(({ id }) => id === websiteId);

  return (
    <BookingWorkspaceNav
      locale={requireLocale(locale)}
      websiteId={websiteId}
      websiteName={workspace?.name ?? ''}
      websiteHref={access.maySection('overview') ? websiteRoutes.detail(websiteId) : undefined}
      workspaces={workspaces.websites}
      isWorkspacesTruncated={workspaces.isTruncated}
      may={access.may}
    />
  );
}

/** Shows an active cross-location cover notice under the workspace bar for employees only. */
async function CoverStrip({ params }: Pick<LayoutProps, 'params'>) {
  const { locale, websiteId } = await params;
  const access = await getWebsiteAccess();
  if (access.tenantId !== websiteId || !access.may('booking.profile.own')) {
    return null;
  }
  return <BookingCoverStrip locale={requireLocale(locale)} websiteId={websiteId} />;
}

export default function BookingWorkspaceLayout({ params, children }: LayoutProps) {
  return (
    <>
      <SectionBar>
        <Suspense fallback={<SectionBarSkeleton hasTrailing />}>
          <WorkspaceBar params={params} />
        </Suspense>
      </SectionBar>
      <Suspense fallback={null}>
        <CoverStrip params={params} />
      </Suspense>
      {children}
    </>
  );
}
