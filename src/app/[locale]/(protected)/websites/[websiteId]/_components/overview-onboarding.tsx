import { getBookingQueries, isBookingSetupComplete } from '@modules/booking';
import { bookingRoutes } from '@modules/booking/client';
import { builderRoutes } from '@modules/builder/client';
import { getDataSourceQueries } from '@modules/data-sources';
import { dataSourceRoutes } from '@modules/data-sources/client';
import { legalRoutes } from '@modules/legal/client';
import { getMapQueries } from '@modules/map';
import { mapRoutes } from '@modules/map/client';
import { loadPublicationStatus } from '@modules/release';
import { releaseRoutes } from '@modules/release/client';
import { OnboardingCard } from '@modules/website';
import type { OnboardingStep } from '@modules/website';

import type { Locale } from '@i18n';

import { orNull } from '@lib/errors/or-null';

import { requireWebsiteAccess } from '@/app/_lib/website-access';

interface OverviewOnboardingProps {
  readonly websiteId: string;
  readonly locale: Locale;
}

function startHref(isAllowed: boolean, href: string): string | null {
  return isAllowed ? href : null;
}

/**
 * Computes the onboarding checklist in dependency order (content, data, maps,
 * bookings, legal compliance, publishing), offering only steps the actor can read.
 */
export async function OverviewOnboarding({ websiteId, locale }: OverviewOnboardingProps) {
  const access = await requireWebsiteAccess(websiteId);
  const [status, setup, sources, maps] = await Promise.all([
    access.may('release.read') ? orNull(loadPublicationStatus(websiteId)) : null,
    access.maySection('bookings')
      ? orNull(getBookingQueries().getBookingSetup.execute({ websiteId }))
      : null,
    access.maySection('data')
      ? orNull(
          getDataSourceQueries().listDataSourcesWithDatasets.execute(websiteId, { pageSize: 1 }),
        )
      : null,
    access.maySection('maps')
      ? orNull(getMapQueries().listSavedMaps.execute(websiteId, { page: 1, pageSize: 1 }))
      : null,
  ]);

  const steps: OnboardingStep[] = [];
  if (status !== null) {
    steps.push({
      id: 'page',
      isDone: status.draft.pageCount > 0,
      href: startHref(access.may('page.create'), builderRoutes.create(websiteId)),
    });
  }
  if (sources !== null) {
    steps.push({
      id: 'dataSource',
      isDone: sources.total > 0,
      href: startHref(access.may('datasource.create'), dataSourceRoutes.sourceNew(websiteId)),
    });
  }
  if (maps !== null) {
    steps.push({
      id: 'map',
      isDone: maps.total > 0,
      // Saving a map requires `page.update`, so creation is offered only to actors who can save.
      href: startHref(access.may('page.update'), mapRoutes.create(websiteId)),
    });
  }
  if (setup !== null) {
    steps.push({
      id: 'booking',
      isDone: isBookingSetupComplete(setup),
      href: bookingRoutes.admin(websiteId),
    });
  }
  if (status !== null) {
    steps.push(
      {
        id: 'legal',
        isDone: !status.draft.legalBlocked,
        href: startHref(access.may('website.update'), legalRoutes.admin(websiteId)),
      },
      {
        id: 'publish',
        isDone: status.live !== null,
        href: startHref(access.maySection('releases'), releaseRoutes.releases(websiteId)),
      },
    );
  }

  return <OnboardingCard locale={locale} steps={steps} />;
}
