import { isAuditDetailValue } from './audit-entry';
import { isValidActorId, isValidWebsiteId, toActorId, toWebsiteId } from './ids';

import type {
  AuditActor,
  AuditActorKind,
  AuditDetailValue,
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
  /**
   * Additional module-specific guard on whether a tenant id names a website.
   * Built-in canonical website id validation always runs first.
   */
  readonly isWebsite?: (tenantId: string) => boolean;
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

/** The module's level, raised to `warn` when the event names an error: the same rule as its log line (`auditLevelOf`). */
function severityOf<T extends string>(
  levels: Readonly<Record<T, AuditSeverity>>,
  event: EventRecord<T>,
): AuditSeverity {
  return typeof event.errorCode === 'string' && event.errorCode !== ''
    ? 'warn'
    : levels[event.type];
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
  const kind = source.policy[event.type];
  if (kind === false) {
    return null;
  }

  const record: EventRecord<T> = event;
  const website = record.websiteId ?? record.tenantId;
  if (
    typeof website !== 'string' ||
    !isValidWebsiteId(website) ||
    !(source.isWebsite?.(website) ?? true)
  ) {
    return null;
  }

  const details: Record<string, AuditDetailValue> = {};
  for (const [name, value] of Object.entries(record)) {
    if (!PLACEMENT_FIELDS.has(name) && isAuditDetailValue(value)) {
      details[name] = value;
    }
  }

  return {
    websiteId: toWebsiteId(website),
    source: source.source,
    type: event.type,
    severity: severityOf(source.levels, record),
    actor: actorOf(record.actorId, kind),
    details,
    occurredAt,
  };
}
