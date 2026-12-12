import { OverviewTile } from '@components/shared/data-panel';

import type { Locale } from '@i18n';

import { getAppFormatters, getTranslations } from '@i18n/server';

import { orNull } from '@lib/errors/or-null';

import { getLegalQueries } from '../../composition';
import { legalRoutes } from '../routes';

export interface LegalOverviewTileProps {
  readonly locale: Locale;
  readonly websiteId: string;
}

/** At-a-glance legal & compliance posture tile for the website overview dashboard. */
export async function LegalOverviewTile({ locale, websiteId }: LegalOverviewTileProps) {
  const [t, format, overview] = await Promise.all([
    getTranslations({ locale, namespace: 'legal' }),
    getAppFormatters(),
    orNull(getLegalQueries().getWebsiteLegalOverview.execute(websiteId)),
  ]);
  if (overview === null) {
    return null;
  }
  const blocking = overview.evaluation.blockingCount;
  const status = overview.isPersistedProfile ? t('overview.configured') : t('overview.defaults');
  const caps = t('overview.capabilitiesCount', {
    count: overview.evaluation.activeCapabilities.length,
  });

  return (
    <OverviewTile
      label={t('overview.title')}
      value={format.number(blocking)}
      detail={`${status} · ${caps}`}
      hint={blocking > 0 ? t('overview.blockingCount', { count: blocking }) : undefined}
      tone={blocking > 0 ? 'warning' : 'default'}
      href={legalRoutes.admin(websiteId)}
    />
  );
}
