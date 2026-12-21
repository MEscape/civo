import { notFound } from 'next/navigation';

import { AuditOverview } from '@modules/audit';
import {
  getAuditQueries,
  getAuthQueries,
  loadMemberNames,
  MemberOverviewTile,
} from '@modules/auth';
import { BookingOverviewTile } from '@modules/booking';
import { PagesOverviewTile } from '@modules/builder';
import { builderRoutes } from '@modules/builder/client';
import { DataSourcesOverviewTile } from '@modules/data-sources';
import { LegalOverviewTile } from '@modules/legal';
import { MapsOverviewTile } from '@modules/map';
import { MediaOverviewTile } from '@modules/media';
import { loadPublicationStatus, PublicationBanner, ReleaseActivityCard } from '@modules/release';
import type { PublicationStatusView } from '@modules/release';
import { releaseRoutes } from '@modules/release/client';
import { WebsiteOverview as WebsiteOverviewScreen } from '@modules/website';
import { websiteRoutes } from '@modules/website/client';

import { I18nProvider } from '@components/providers/i18n-provider';

import { redirect } from '@i18n';
import type { Locale } from '@i18n';

import { orNull } from '@lib/errors/or-null';
import { normalizeUuid } from '@lib/utils';

import { orFail } from '@/app/_lib/or-fail';
import { requireWebsiteAccess } from '@/app/_lib/website-access';

import { OverviewOnboarding } from './overview-onboarding';

interface OverviewProps {
  readonly websiteId: string;
  readonly locale: Locale;
}

async function MemberMetricTile({ websiteId, locale }: OverviewProps) {
  const summary = await orNull(getAuthQueries().getMemberSummary.execute(websiteId));
  return summary === null ? null : (
    <MemberOverviewTile
      locale={locale}
      summary={summary}
      usersHref={websiteRoutes.users(websiteId)}
    />
  );
}

async function ReleaseActivitySection({
  websiteId,
  locale,
  status,
  linkToReleases,
}: OverviewProps & { readonly status: PublicationStatusView; readonly linkToReleases: boolean }) {
  const authors = await loadMemberNames(
    status.recent.map((release) => release.publishedBy),
    { kind: 'website', websiteId },
  );
  return (
    <ReleaseActivityCard
      locale={locale}
      websiteId={websiteId}
      status={status}
      linkToReleases={linkToReleases}
      authors={authors}
    />
  );
}

function buildMetricTiles(
  access: Awaited<ReturnType<typeof requireWebsiteAccess>>,
  props: OverviewProps,
) {
  const tiles = [
    access.maySection('builder') && <PagesOverviewTile key="pages" {...props} />,
    access.maySection('media') && <MediaOverviewTile key="media" {...props} />,
    access.maySection('maps') && <MapsOverviewTile key="maps" {...props} />,
    access.maySection('data') && <DataSourcesOverviewTile key="data" {...props} />,
    access.maySection('bookings') && <BookingOverviewTile key="bookings" {...props} />,
    access.maySection('legal') && <LegalOverviewTile key="legal" {...props} />,
    access.maySection('users') && <MemberMetricTile key="people" {...props} />,
  ];
  return tiles.filter((tile) => tile !== false);
}

/** Composes cross-module overview tiles; each capability owns its own query and presentation. */
export async function WebsiteOverview({ websiteId, locale }: OverviewProps) {
  const access = await requireWebsiteAccess(websiteId);
  const canonicalWebsiteId = normalizeUuid(websiteId) ?? websiteId;
  if (!access.maySection('overview')) {
    const landing = access.sections(canonicalWebsiteId)[0];
    return landing === undefined ? notFound() : redirect({ href: landing.href, locale });
  }

  const status = access.may('release.read')
    ? await orFail(loadPublicationStatus(canonicalWebsiteId))
    : null;
  const props = { websiteId: canonicalWebsiteId, locale };

  return (
    <WebsiteOverviewScreen
      {...props}
      isLive={status === null ? null : status.live !== null}
      editHref={access.maySection('builder') ? builderRoutes.pages(canonicalWebsiteId) : null}
      publicSiteHref={releaseRoutes.publicSite}
      sections={{
        publication:
          status === null ? null : (
            <I18nProvider locale={locale} namespaces={['release']}>
              <PublicationBanner
                {...props}
                status={status}
                mayPublish={access.may('release.publish')}
                mayUpdate={access.may('release.publish')}
              />
            </I18nProvider>
          ),
        onboarding: <OverviewOnboarding {...props} />,
        metrics: buildMetricTiles(access, props),
        activity: access.maySection('audit') ? (
          <AuditOverview
            {...props}
            auditHref={websiteRoutes.audit(canonicalWebsiteId)}
            queries={getAuditQueries()}
          />
        ) : null,
        releases:
          status === null ? null : (
            <ReleaseActivitySection
              {...props}
              status={status}
              linkToReleases={access.maySection('releases')}
            />
          ),
      }}
    />
  );
}
