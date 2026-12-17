import type { Locale } from '@i18n';

import { orNull } from '@lib/errors/or-null';
import { unique } from '@lib/utils';

import { getAuditQueries } from '../../composition';
import { loadAuditEventLabels } from '../loaders/load-audit-event-labels';

import { AuditDigestCard } from './audit-digest-card';

interface OverviewAuditProps {
  readonly websiteId: string;
  readonly locale: Locale;
  readonly auditHref: string;
}

async function loadOverviewDigest(websiteId: string, locale: Locale) {
  const queries = getAuditQueries();
  const digestResult = await queries.getAuditDigest.execute(websiteId);
  if (digestResult.isErr()) {
    if (digestResult.error.kind === 'unauthorized' || digestResult.error.kind === 'forbidden') {
      return null;
    }
    throw new Error(digestResult.error.code, { cause: digestResult.error });
  }

  const digest = digestResult.value;
  const actorIds = unique(
    digest.recent.flatMap((entry) => (entry.actorId === null ? [] : [entry.actorId])),
  );

  const [members, eventLabels] = await Promise.all([
    actorIds.length > 0
      ? orNull(queries.resolveMemberNames(actorIds, { kind: 'website', websiteId }))
      : Promise.resolve({ names: [] }),
    loadAuditEventLabels(locale, digest.recent),
  ]);

  return {
    digest,
    eventLabels,
    names:
      members === null
        ? null
        : Object.fromEntries(members.names.map((member) => [member.id, member.name])),
  };
}

/**
 * What was recorded lately across every module, for those who may read the audit log.
 * Hides the card only on expected access denial; infrastructure and wiring failures propagate.
 */
export async function AuditOverview({ websiteId, locale, auditHref }: OverviewAuditProps) {
  const loaded = await loadOverviewDigest(websiteId, locale);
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
