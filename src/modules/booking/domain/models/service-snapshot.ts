import { createSlotRules } from '../scheduling/slot-rules';

import type { BookableService, ServiceRequirement } from './bookable-service';

export interface ServiceSnapshot {
  readonly serviceName: string;
  readonly durationMinutes: number;
  readonly preparationMinutes: number;
  readonly cleanupMinutes: number;
  readonly requirements: readonly ServiceRequirement[];
}

/** Captures the service definition at booking time (pass the location-resolved service). */
export function snapshotOf(service: BookableService): ServiceSnapshot {
  return {
    serviceName: service.name,
    durationMinutes: service.rules.durationMinutes,
    preparationMinutes: service.rules.preparationMinutes,
    cleanupMinutes: service.rules.cleanupMinutes,
    requirements: service.requirements,
  };
}

/** Reconstructs the service rules and requirements as they stood when the booking was created. */
export function serviceAsBooked(
  service: BookableService,
  snapshot: ServiceSnapshot | null,
): BookableService {
  if (snapshot === null) {
    return service;
  }
  const rules = createSlotRules({
    durationMinutes: snapshot.durationMinutes,
    preparationMinutes: snapshot.preparationMinutes,
    cleanupMinutes: snapshot.cleanupMinutes,
    stepMinutes: service.rules.stepMinutes,
  });
  return {
    ...service,
    rules: rules.isOk() ? rules.value : service.rules,
    requirements: snapshot.requirements,
  };
}
