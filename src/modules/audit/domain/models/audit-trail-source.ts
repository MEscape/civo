import { isBlank, normalizeUuid } from '@lib/utils';

import { isAuditDetailValue } from './audit-entry';
import { isValidActorId, toActorId, toWebsiteId } from './ids';

import type {
  AuditActor,
  AuditActorKind,
  AuditDetails,
  AuditSeverity,
  AuditSource,
  NewAuditEntry,
} from './audit-entry';

/**
 * Which of a module's events the trail keeps, per event type: the kind of
 * actor behind it when the event names no `actorId` (`member` when it always
 * names one), or `false` for operational noise (a visitor's abandoned hold, a
 * housekeeping sweep) that stays in the logs only. Exhaustive like the
 * module's level table, so a new event type does not compile until someone
 * decides whether it belongs in the trail.
 */
export type AuditTrailPolicy<T extends string> = Readonly<Record<T, AuditActorKind | false>>;

/** Everything the trail needs to know about one module's events. */
export interface AuditTrailSource<T extends string> {
  readonly source: AuditSource;
  /** The module's own log levels; `warn` becomes a warning in the trail. */
  readonly levels: Readonly<Record<T, AuditSeverity>>;
  readonly policy: AuditTrailPolicy<T>;
}

interface EventRecord<T extends string> {
  readonly type: T;
  readonly websiteId?: unknown;
  readonly tenantId?: unknown;
  readonly actorId?: unknown;
  readonly errorCode?: unknown;
  readonly [key: string]: unknown;
}

/** Fields that place an event (where, who), as opposed to the ones that describe it. */
const PLACEMENT_FIELDS: ReadonlySet<string> = new Set(['type', 'tenantId', 'websiteId', 'actorId']);

function actorOf(actorId: unknown, kind: AuditActorKind): AuditActor {
  if (typeof actorId === 'string' && isValidActorId(actorId)) {
    return { kind: 'member', id: toActorId(actorId) };
  }
  // An event of a member's action names its actor; one without a valid actor id was caused by the system.
  return kind === 'member' ? { kind: 'system' } : { kind };
}

/** The module's level, raised to `warn` when the event carries a non-blank own `errorCode`: identical to `auditLevelOf`. */
function severityOf<T extends string>(
  levels: Readonly<Record<T, AuditSeverity>>,
  event: EventRecord<T>,
): AuditSeverity {
  const errorCode: unknown = Object.hasOwn(event, 'errorCode') ? event.errorCode : undefined;
  return typeof errorCode === 'string' && !isBlank(errorCode) ? 'warn' : levels[event.type];
}

function detailsOf<T extends string>(record: EventRecord<T>): AuditDetails {
  return Object.fromEntries(
    Object.entries(record).flatMap(([name, value]) => {
      if (PLACEMENT_FIELDS.has(name) || !isAuditDetailValue(value)) {
        return [];
      }
      // Snapshot string arrays so later caller mutations never alter the queued entry.
      return [[name, typeof value === 'object' && value !== null ? [...value] : value] as const];
    }),
  );
}

function retainedActorKind<T extends string>(
  source: AuditTrailSource<T>,
  type: T,
): AuditActorKind | null {
  if (!Object.hasOwn(source.policy, type)) {
    return null;
  }
  const kind = source.policy[type];
  return kind === false ? null : kind;
}

/** Whether `source`'s policy retains `type` in the durable trail. */
export function isEventRetained<T extends string>(source: AuditTrailSource<T>, type: T): boolean {
  return retainedActorKind(source, type) !== null;
}

/**
 * The trail entry for one module event, or `null` when the trail does not
 * keep it: the policy leaves it out, or it belongs to no valid website. A tenant
 * is its website, so an event that only carries `tenantId` is placed by it.
 * Events are free of content and personal data by their own contract; this
 * keeps only plain JSON-safe values, so nothing structured slips into the trail.
 */
export function toAuditEntry<T extends string>(
  event: { readonly type: T },
  source: AuditTrailSource<T>,
  occurredAt: Date,
): NewAuditEntry | null {
  const kind = retainedActorKind(source, event.type);
  if (kind === null) {
    return null;
  }

  const record: EventRecord<T> = event;
  const rawWebsite = record.websiteId ?? record.tenantId;
  const website = typeof rawWebsite === 'string' ? normalizeUuid(rawWebsite) : null;
  if (website === null) {
    return null;
  }

  return {
    websiteId: toWebsiteId(website),
    source: source.source,
    type: event.type,
    severity: severityOf(source.levels, record),
    actor: actorOf(record.actorId, kind),
    details: detailsOf(record),
    occurredAt,
  };
}
