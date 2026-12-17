import type { Locale } from '@i18n';

import { loadAuditAdministration } from '../loaders/load-audit-administration';

import { AuditLog } from './audit-log';

import type { AuditReaders } from '../../application/contracts/audit-views';
import type {
  AuditAdministrationScope,
  ResolveAuditSubjects,
} from '../loaders/load-audit-administration';

export interface AuditAdministrationProps {
  readonly locale: Locale;
  readonly pathname: string;
  readonly scope: AuditAdministrationScope;
  readonly searchParams: Readonly<Record<string, string | string[] | undefined>>;
  readonly queries: AuditReaders;
  /** Names what the entries refer to; the route supplies it because audit may not reach those modules. */
  readonly resolveSubjects?: ResolveAuditSubjects | undefined;
}

/**
 * Top-level Server Component for the audit log in both website-specific and cross-website scopes.
 * Encapsulates data fetching, search parameter parsing, and view resolution so route pages stay
 * declarative. All rendered audit components are Server Components so no client i18n payload is shipped.
 */
export async function AuditAdministration({
  locale,
  pathname,
  scope,
  searchParams,
  queries,
  resolveSubjects,
}: AuditAdministrationProps) {
  const view = await loadAuditAdministration({
    locale,
    scope,
    searchParams,
    queries,
    resolveSubjects,
  });

  return (
    <AuditLog
      locale={locale}
      pathname={pathname}
      filter={view.filter}
      trail={view.trail}
      eventLabels={view.eventLabels}
      names={view.names}
      subjects={view.subjects}
      websites={view.websites}
      websiteAuditHref={view.websiteAuditHref}
    />
  );
}
