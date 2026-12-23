import { AlertTriangle, Info } from '@components/icons/icons';
import { buttonVariants } from '@components/ui/button';

import { Link } from '@i18n';

import { buildQueryString, cn } from '@lib/utils';

import { EMPTY_AUDIT_FILTER } from '../../application/contracts/audit-views';
import { auditParamsOf } from '../schemas/audit-filter-schema';

import { Fact, FactValue } from './audit-fact-value';

import type { AuditEntryView, AuditFilter } from '../../application/contracts/audit-views';
import type { EntryDescription } from '../entries/audit-entry-context';
import type { AppFormatters, AuditTranslator } from '../translation/translator';

/**
 * How serious an entry is, as a small tinted icon ahead of its name: an
 * information or a warning. The icon differs too, so colour is never the
 * only signal, and its name is read out.
 */
export function SeverityMark({
  severity,
  label,
}: {
  readonly severity: AuditEntryView['severity'];
  readonly label: string;
}) {
  const isWarning = severity === 'warn';
  const Icon = isWarning ? AlertTriangle : Info;
  return (
    <span
      title={label}
      className={cn(
        'flex size-6 shrink-0 items-center justify-center rounded-full border',
        isWarning
          ? 'border-warning-border bg-warning-subtle text-warning'
          : 'border-info-border bg-info-subtle text-info',
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

interface AuditEntryDetailsProps {
  readonly entry: AuditEntryView;
  readonly described: EntryDescription;
  readonly t: AuditTranslator;
  readonly format: AppFormatters;
  readonly pathname: string;
  readonly filter: AuditFilter;
  readonly pageSize?: number | undefined;
  readonly names: Readonly<Record<string, string>> | null;
  readonly showIds: boolean;
  readonly websiteAuditHref?: ((websiteId: string) => string) | undefined;
}

/** The follow-up questions an entry raises, as links: what else did this person do, and how often did this happen. */
function EntryActions({
  entry,
  described,
  t,
  pathname,
  filter,
  pageSize,
  websiteAuditHref,
}: Pick<
  AuditEntryDetailsProps,
  'entry' | 'described' | 't' | 'pathname' | 'filter' | 'pageSize' | 'websiteAuditHref'
>) {
  const hrefWith = (narrowed: Partial<AuditFilter>) =>
    `${pathname}${buildQueryString({
      ...auditParamsOf({ ...filter, ...narrowed }),
      pageSize,
    })}`;

  return (
    <p className="flex flex-wrap gap-2">
      {entry.actor.kind === 'member' && (
        <Link
          href={hrefWith({ actor: entry.actor })}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          {t('list.byActor', { name: described.actor })}
        </Link>
      )}
      <Link
        href={hrefWith({ source: entry.source, type: entry.type })}
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
      >
        {t('list.byEvent', { label: described.label })}
      </Link>
      {websiteAuditHref !== undefined && (
        <Link
          href={`${websiteAuditHref(entry.websiteId)}${buildQueryString(auditParamsOf({ ...EMPTY_AUDIT_FILTER, type: entry.type, period: 'all' }))}`}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          {t('list.inWebsite')}
        </Link>
      )}
    </p>
  );
}

/** Everything an entry recorded, each value named and the things it refers to linked by their current names. */
export function AuditEntryDetails({
  entry,
  described,
  t,
  format,
  pathname,
  filter,
  pageSize,
  names,
  showIds,
  websiteAuditHref,
}: AuditEntryDetailsProps) {
  return (
    <div className="space-y-4 bg-canvas p-4 text-sm">
      <dl
        aria-label={t('list.details')}
        className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2"
      >
        <Fact label={t('details.when')}>{format.dateTime(entry.occurredAt)}</Fact>
        <Fact label={t('details.who')}>{described.actor}</Fact>
        {described.websiteName !== null && (
          <Fact label={t('details.website')}>{described.websiteName}</Fact>
        )}
        {described.facts.map((fact) => (
          <Fact key={fact.field} label={fact.label === null ? fact.field : t(fact.label)}>
            <FactValue t={t} format={format} fact={fact} names={names} showIds={showIds} />
          </Fact>
        ))}
      </dl>
      <EntryActions
        entry={entry}
        described={described}
        t={t}
        pathname={pathname}
        filter={filter}
        pageSize={pageSize}
        websiteAuditHref={websiteAuditHref}
      />
    </div>
  );
}
