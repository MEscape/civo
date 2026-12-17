import type { Locale } from '@i18n';

import { escalate } from '@lib/errors/escalate';
import { unique } from '@lib/utils';

import { loadAuditEventLabels } from './load-audit-event-labels';

import type { AuditDigestReader, AuditDigestView } from '../../application/contracts/audit-views';

export interface LoadAuditOverviewInput {
  readonly websiteId: string;
  readonly locale: Locale;
  readonly queries: AuditDigestReader;
}

export interface AuditOverviewModel {
  readonly digest: AuditDigestView;
  readonly eventLabels: Readonly<Record<string, string>>;
  readonly names: Readonly<Record<string, string>> | null;
}

/**
 * Loads the website overview audit digest and its display labels.
 * Returns `null` on expected refusal (`unauthorized`, `forbidden`, `validation`); escalates
 * infrastructure failures through the shared error boundary logger. Optional member-name
 * enrichment degrades to `null` rather than failing an authorized overview.
 */
export async function loadAuditOverview({
  websiteId,
  locale,
  queries,
}: LoadAuditOverviewInput): Promise<AuditOverviewModel | null> {
  const digestResult = await queries.getAuditDigest.execute(websiteId);
  if (digestResult.isErr()) {
    const { kind } = digestResult.error;
    if (kind === 'unauthorized' || kind === 'forbidden' || kind === 'validation') {
      return null;
    }
    escalate(digestResult.error);
  }

  const digest = digestResult.value;
  const actorIds = unique(
    digest.recent.flatMap((entry) => (entry.actorId === null ? [] : [entry.actorId])),
  );

  const [names, eventLabels] = await Promise.all([
    actorIds.length > 0 && queries.resolveMemberNames !== undefined
      ? queries.resolveMemberNames(actorIds, { kind: 'website', websiteId }).match(
          (found) => Object.fromEntries(found.names.map((member) => [member.id, member.name])),
          () => null,
        )
      : Promise.resolve<Readonly<Record<string, string>> | null>(null),
    loadAuditEventLabels(locale, digest.recent),
  ]);

  return { digest, eventLabels, names };
}
