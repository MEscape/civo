import { AdminPage, AdminPageHeader } from '@components/layout/admin-page';

import type { Locale } from '@i18n';

import { getTranslations } from '@i18n/server';

import { loadAuditAdministration } from '../loaders/load-audit-administration';

import { AuditLog } from './audit-log';

import type {
  AuditAcrossWebsitesView,
  AuditReaders,
  AuditTrailView,
} from '../../application/contracts/audit-views';
import type {
  AuditAdministrationScope,
  ResolveAuditSubjects,
} from '../loaders/load-audit-administration';

interface AuditAdministrationProps {
  readonly locale: Locale;
  readonly pathname: string;
  readonly scope: AuditAdministrationScope;
  readonly searchParams: Readonly<Record<string, string | string[] | undefined>>;
  readonly queries: AuditReaders;
  /** Names what the entries refer to; the route supplies it because audit may not reach those modules. */
  readonly resolveSubjects?: ResolveAuditSubjects | undefined;
}

function headerKeysOf(
  scope: AuditAdministrationScope,
  trail: AuditTrailView | AuditAcrossWebsitesView,
) {
  if (scope.kind === 'website') {
    return { title: 'page.title', description: 'page.description' } as const;
  }
  return 'reach' in trail && trail.reach === 'platform'
    ? ({ title: 'platform.title', description: 'platform.description' } as const)
    : ({ title: 'across.title', description: 'across.description' } as const);
}

/**
 * Top-level Server Component for the audit log in both website-specific and cross-website scopes.
 * Encapsulates data fetching, page framing, search parameter parsing, and view resolution so route
 * pages stay declarative and headers accurately reflect whether the reader holds platform-wide or
 * website-scoped reach.
 */
export async function AuditAdministration({
  locale,
  pathname,
  scope,
  searchParams,
  queries,
  resolveSubjects,
}: AuditAdministrationProps) {
  const [view, t] = await Promise.all([
    loadAuditAdministration({ locale, scope, searchParams, queries, resolveSubjects }),
    getTranslations<'audit'>({ locale, namespace: 'audit' }),
  ]);
  const header = headerKeysOf(scope, view.trail);

  return (
    <AdminPage>
      <AdminPageHeader title={t(header.title)} description={t(header.description)} />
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
    </AdminPage>
  );
}
