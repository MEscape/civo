import type { Locale } from '@i18n';

import { loadAuditOverview } from '../loaders/load-audit-overview';

import { AuditDigestCard } from './audit-digest-card';

import type { AuditDigestReader } from '../../application/contracts/audit-views';

export interface AuditOverviewProps {
  readonly websiteId: string;
  readonly locale: Locale;
  readonly auditHref: string;
  readonly queries: AuditDigestReader;
}

/**
 * What was recorded lately across every module, for those who may read the audit log.
 * Hides the card only on expected refusal; infrastructure failures escalate to the route boundary.
 */
export async function AuditOverview({ websiteId, locale, auditHref, queries }: AuditOverviewProps) {
  const loaded = await loadAuditOverview({ websiteId, locale, queries });
  if (loaded === null) {
    return null;
  }

  return (
    <AuditDigestCard
      locale={locale}
      digest={loaded.digest}
      auditHref={auditHref}
      eventLabels={loaded.eventLabels}
      names={loaded.names}
    />
  );
}
