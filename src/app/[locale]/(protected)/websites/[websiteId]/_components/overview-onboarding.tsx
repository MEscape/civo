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
import { normalizeUuid } from '@lib/utils';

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
 * bookings, legal compliance, publishing), checking exact read permissions before each
 * query so overview loads never emit spurious authorization-denial audit entries.
 */
export async function OverviewOnboarding({ websiteId, locale }: OverviewOnboardingProps) {
  const access = await requireWebsiteAccess(websiteId);
  const canonicalWebsiteId = normalizeUuid(websiteId) ?? websiteId;
  const [status, setup, sources, maps] = await Promise.all([
    access.may('release.read') ? orNull(loadPublicationStatus(canonicalWebsiteId)) : null,
    access.may('booking.read')
      ? orNull(getBookingQueries().getBookingSetup.execute({ websiteId: canonicalWebsiteId }))
      : null,
    access.may('datasource.read') && access.may('dataset.read')
      ? orNull(
          getDataSourceQueries().listDataSourcesWithDatasets.execute(canonicalWebsiteId, {
            pageSize: 1,
          }),
        )
      : null,
    access.may('page.read')
      ? orNull(getMapQueries().listSavedMaps.execute(canonicalWebsiteId, { page: 1, pageSize: 1 }))
      : null,
  ]);

  const steps: OnboardingStep[] = [];
  if (status !== null) {
    steps.push({
      id: 'page',
      isDone: status.draft.pageCount > 0,
      href: startHref(access.may('page.create'), builderRoutes.create(canonicalWebsiteId)),
    });
  }
  if (sources !== null) {
    steps.push({
      id: 'dataSource',
      isDone: sources.total > 0,
      href: startHref(
        access.may('datasource.create'),
        dataSourceRoutes.sourceNew(canonicalWebsiteId),
      ),
    });
  }
  if (maps !== null) {
    steps.push({
      id: 'map',
      isDone: maps.total > 0,
      // Saving a map requires `page.update`, so creation is offered only to actors who can save.
      href: startHref(access.may('page.update'), mapRoutes.create(canonicalWebsiteId)),
    });
  }
  if (setup !== null) {
    steps.push({
      id: 'booking',
      isDone: isBookingSetupComplete(setup),
      href: bookingRoutes.admin(canonicalWebsiteId),
    });
  }
  if (status !== null) {
    steps.push(
      {
        id: 'legal',
        isDone: !status.draft.legalBlocked,
        href: startHref(access.may('website.update'), legalRoutes.admin(canonicalWebsiteId)),
      },
      {
        id: 'publish',
        isDone: status.live !== null,
        href: startHref(access.maySection('releases'), releaseRoutes.releases(canonicalWebsiteId)),
      },
    );
  }

  return <OnboardingCard locale={locale} steps={steps} />;
}
