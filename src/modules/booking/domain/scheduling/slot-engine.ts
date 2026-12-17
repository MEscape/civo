import { addLocalDays } from '../time/local-date';
import { datesOf } from '../time/local-date-range';
import { resolveLocalTime, startOfLocalDay } from '../time/local-time-resolution';
import { intervalsOverlap, listCovers, listOverlaps } from '../time/time-interval';
import { MINUTES_PER_DAY } from '../time/time-of-day';
import { wallClockOf } from '../time/time-zone';

import { hullOf, spanWithMargins } from './occupancy';
import { matchResources } from './resource-matching';
import { appointmentAt } from './slot-rules';
import { isStartAllowed } from './start-window';

import type {
  PlannedSlot,
  ResourceSchedule,
  Scheduling,
  SlotAssessment,
  SlotRejection,
} from './scheduling-types';
import type { SlotRules } from './slot-rules';
import type { Instant } from '../time/instant';
import type { LocalTimeResolution } from '../time/local-time-resolution';
import type { TimeInterval } from '../time/time-interval';

function offeredInstant(resolution: LocalTimeResolution): Instant | null {
  switch (resolution.kind) {
    case 'exact':
      return resolution.instant;
    case 'ambiguous':
      return resolution.first;
    case 'gap':
      return null;
  }
}

function isGridStart(scheduling: Scheduling, start: Instant): boolean {
  const { date, minuteOfDay } = wallClockOf(start, scheduling.zone);
  return (
    minuteOfDay % scheduling.rules.stepMinutes === 0 &&
    offeredInstant(resolveLocalTime(date, minuteOfDay, scheduling.zone)) === start
  );
}

function spanFor(
  resource: ResourceSchedule,
  appointment: TimeInterval,
  rules: SlotRules,
): TimeInterval {
  return spanWithMargins(
    appointment,
    resource.margins ?? { before: rules.preparationMinutes, after: rules.cleanupMinutes },
  );
}

function isFreeFor(resource: ResourceSchedule, span: TimeInterval): boolean {
  return listCovers(resource.availability, span) && !listOverlaps(resource.busy, span);
}

function rejected(reason: SlotRejection): SlotAssessment {
  return { kind: 'rejected', reason };
}

function resourceMapOf(scheduling: Scheduling): ReadonlyMap<string, ResourceSchedule> {
  return new Map(
    scheduling.pools.flatMap((pool) => pool.resources.map((resource) => [resource.id, resource])),
  );
}

function spansOf(params: {
  readonly known: ReadonlyMap<string, ResourceSchedule>;
  readonly rules: SlotRules;
  readonly appointment: TimeInterval;
  readonly resourceIds: readonly string[];
}): Record<string, TimeInterval> {
  const { known, rules, appointment, resourceIds } = params;
  return Object.fromEntries(
    resourceIds.flatMap((id) => {
      const resource = known.get(id);
      return resource === undefined ? [] : [[id, spanFor(resource, appointment, rules)]];
    }),
  );
}

function competingDemands(
  scheduling: Scheduling,
  appointment: TimeInterval,
  wanted: ReadonlySet<string>,
): string[][] {
  const { rules, openDemands } = scheduling;
  const staffSpan = spanWithMargins(appointment, {
    before: rules.preparationMinutes,
    after: rules.cleanupMinutes,
  });
  return openDemands
    .filter(
      (demand) =>
        intervalsOverlap(demand.span, staffSpan) &&
        demand.candidateIds.some((id) => wanted.has(id)),
    )
    .map(({ candidateIds }) => [...candidateIds]);
}

function assessGridStart(
  scheduling: Scheduling,
  start: Instant,
  known: ReadonlyMap<string, ResourceSchedule>,
): SlotAssessment {
  if (!isStartAllowed(scheduling.startWindow, start)) {
    return rejected('outside-start-window');
  }
  const appointment = appointmentAt(start, scheduling.rules);
  if (!listCovers(scheduling.openWindows, appointment)) {
    return rejected('outside-open-hours');
  }
  const { rules } = scheduling;
  const demands = scheduling.pools.flatMap((pool) => {
    const candidates = pool.resources
      .filter((resource) => isFreeFor(resource, spanFor(resource, appointment, rules)))
      .map((resource) => resource.id);
    return Array.from({ length: pool.count }, () => candidates);
  });
  const wanted = new Set(demands.flat());
  const matched = matchResources([
    ...demands,
    ...competingDemands(scheduling, appointment, wanted),
  ]);
  if (matched === null) {
    return rejected('resources-unavailable');
  }
  const assignment = matched.slice(0, demands.length);
  const resourceSpans = spansOf({ known, rules, appointment, resourceIds: assignment });
  let offset = 0;
  const requirementResourceIds = scheduling.pools.map((pool) => {
    const ids = assignment.slice(offset, offset + pool.count);
    offset += pool.count;
    return ids;
  });
  return {
    kind: 'planned',
    slot: {
      start,
      end: appointment.end,
      occupied: hullOf([appointment, ...Object.values(resourceSpans)]) ?? appointment,
      resourceSpans,
      resourceIds: [...assignment].sort(),
      requirementResourceIds,
    },
  };
}

export function assessSlot(scheduling: Scheduling, start: Instant): SlotAssessment {
  return isGridStart(scheduling, start)
    ? assessGridStart(scheduling, start, resourceMapOf(scheduling))
    : rejected('off-grid');
}

export function findSlots(scheduling: Scheduling): PlannedSlot[] {
  if (
    scheduling.openWindows.length === 0 ||
    scheduling.startWindow.until <= scheduling.startWindow.from ||
    scheduling.pools.some((pool) => pool.resources.length < pool.count)
  ) {
    return [];
  }
  const known = resourceMapOf(scheduling);
  const slots: PlannedSlot[] = [];
  for (const date of datesOf(scheduling.range)) {
    const daySpan: TimeInterval = {
      start: startOfLocalDay(date, scheduling.zone),
      end: startOfLocalDay(addLocalDays(date, 1), scheduling.zone),
    };
    if (
      daySpan.end <= scheduling.startWindow.from ||
      daySpan.start >= scheduling.startWindow.until ||
      !listOverlaps(scheduling.openWindows, daySpan)
    ) {
      continue;
    }
    for (let minute = 0; minute < MINUTES_PER_DAY; minute += scheduling.rules.stepMinutes) {
      const start = offeredInstant(resolveLocalTime(date, minute, scheduling.zone));
      const assessment = start === null ? null : assessGridStart(scheduling, start, known);
      if (assessment?.kind === 'planned') {
        slots.push(assessment.slot);
      }
    }
  }
  return slots;
}
