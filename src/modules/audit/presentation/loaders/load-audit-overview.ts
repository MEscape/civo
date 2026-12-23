import type { Locale } from '@i18n';

import { orNull } from '@lib/errors/or-null';
import { normalizeUuid, unique } from '@lib/utils';

import { loadAuditEventLabels } from './load-audit-event-labels';
import { resolveMemberNameMap } from './resolve-member-names';

import type { AuditDigestReader, AuditDigestView } from '../../application/contracts/audit-views';

interface LoadAuditOverviewInput {
  readonly websiteId: string;
  readonly locale: Locale;
  readonly queries: AuditDigestReader;
}

interface AuditOverviewModel {
  readonly digest: AuditDigestView;
  readonly eventLabels: Readonly<Record<string, string>>;
  readonly names: Readonly<Record<string, string>> | null;
}

/**
 * Loads the website overview audit digest and its display labels.
 * Returns `null` on expected refusal; escalates infrastructure failures through `orNull`.
 * Optional member-name enrichment degrades to `null` rather than failing an authorized overview.
 */
export async function loadAuditOverview({
  websiteId,
  locale,
  queries,
}: LoadAuditOverviewInput): Promise<AuditOverviewModel | null> {
  const canonicalWebsiteId = normalizeUuid(websiteId) ?? websiteId;
  const digest = await orNull(queries.getAuditDigest.execute(canonicalWebsiteId));
  if (digest === null) {
    return null;
  }

  const actorIds = unique(
    digest.recent.flatMap((entry) => (entry.actor.kind === 'member' ? [entry.actor.id] : [])),
  );

  const [resolvedNames, eventLabels] = await Promise.all([
    resolveMemberNameMap(queries.resolveMemberNames, actorIds, {
      kind: 'website',
      websiteId: canonicalWebsiteId,
    }),
    loadAuditEventLabels(locale, digest.recent),
  ]);

  return { digest, eventLabels, names: resolvedNames?.names ?? null };
}
