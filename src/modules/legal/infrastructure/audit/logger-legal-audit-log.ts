import type { AuditTrailPolicy } from '@modules/audit';

import { createAuditLog } from '@lib/logger';

import type { LegalAuditLog, LegalEvent } from '../../domain/ports/legal-audit-log.port';

export const LEVEL_BY_EVENT = {
  'legal.profile_updated': 'info',
  'legal.profile_provisioned': 'info',
} as const satisfies Record<LegalEvent['type'], 'info' | 'warn'>;

/** Structured logger sink for legal compliance configuration changes; never throws. */
export const loggerLegalAuditLog: LegalAuditLog = createAuditLog('legal.audit', LEVEL_BY_EVENT);

export const TRAIL_BY_EVENT = {
  'legal.profile_updated': 'member',
  'legal.profile_provisioned': 'system',
} as const satisfies AuditTrailPolicy<LegalEvent['type']>;
