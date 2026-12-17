/**
 * Server-side public API of the audit module: the durable trail every module feeds through
 * `withAuditTrail` in its composition root, explicit read query construction (`createAuditQueries`),
 * and server presentation components. Every read query authorizes the reader through the explicit
 * `AuditAccess` port supplied by the application composition boundary.
 */

export { createAuditQueries, startAuditRetention, withAuditTrail } from './composition';

export { toWebsiteId } from './domain/models/ids';

export { AuditAdministration } from './presentation/components/audit-administration';
export type { AuditAdministrationProps } from './presentation/components/audit-administration';
export type {
  AuditAdministrationScope,
  ResolveAuditSubjects,
} from './presentation/loaders/load-audit-administration';
export { AuditOverview } from './presentation/components/audit-overview';

export { default as enAudit } from './presentation/i18n/en.json';
export { default as deAudit } from './presentation/i18n/de.json';

export type {
  AuditAccess,
  AuditDigestReader,
  AuditQueries,
  AuditReaders,
  AuditSubjectIds,
  AuditSubjectKind,
  AuditSubjects,
  AuditSubjectView,
  AuditTrailPolicy,
  MemberNamesResolver,
  MemberNamesScope,
} from './application/contracts/audit-views';
