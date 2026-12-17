import { deepEqual, omit } from '@lib/utils';

import { createSlotRules } from '../../domain/scheduling/slot-rules';
import { SERVICE_LIMITS } from '../contracts/booking-constraints';

import type { ParsedSharedPart } from './parse-service-input';
import type { ChangePolicy, ServiceRequirement } from '../../domain/models/bookable-service';
import type { ServiceLocationSetting } from '../../domain/models/service-location';
import type {
  NewService,
  StoredService,
  StoredServiceLocation,
} from '../../domain/models/stored-service';

const NEW_SERVICE_BASE = {
  information: [
    { field: 'firstName', isRequired: true },
    { field: 'lastName', isRequired: true },
    { field: 'email', isRequired: true },
  ],
  assignmentMode: 'automatic',
  availability: null,
  participantsPerBooking: 1,
  participantsPerSession: 1,
  stepMinutes: SERVICE_LIMITS.defaultStepMinutes,
  isCancellationAllowed: true,
  isReschedulingAllowed: true,
} as const;

export type DefinitionBase = Pick<
  StoredService,
  | 'information'
  | 'assignmentMode'
  | 'availability'
  | 'participantsPerBooking'
  | 'participantsPerSession'
  | 'homeLocationId'
  | 'copiedFromLocationId'
  | 'isActive'
> & {
  readonly stepMinutes: number;
  readonly isCancellationAllowed: boolean;
  readonly isReschedulingAllowed: boolean;
};

export function baseOf(service: StoredService): DefinitionBase {
  return {
    information: service.information,
    assignmentMode: service.assignmentMode,
    availability: service.availability,
    participantsPerBooking: service.participantsPerBooking,
    participantsPerSession: service.participantsPerSession,
    homeLocationId: service.homeLocationId,
    copiedFromLocationId: service.copiedFromLocationId,
    isActive: service.isActive,
    stepMinutes: service.rules.stepMinutes,
    isCancellationAllowed: service.cancellation.isAllowed,
    isReschedulingAllowed: service.rescheduling.isAllowed,
  };
}

export function newBase(origin: Pick<DefinitionBase, 'homeLocationId' | 'copiedFromLocationId'>) {
  return { ...NEW_SERVICE_BASE, isActive: true, ...origin } satisfies DefinitionBase;
}

function employeeRequirements(shared: ParsedSharedPart): ServiceRequirement[] {
  if (shared.employee === 'none') {
    return [];
  }
  return [
    {
      resourceType: 'employee',
      skills: shared.qualification === null ? [] : [shared.qualification],
      count: 1,
      resourceIds: null,
    },
  ];
}

function policyOf(
  isAllowed: boolean,
  shared: ParsedSharedPart,
  deadline: ParsedSharedPart['cancelUntilMinutes'],
): ChangePolicy {
  return { isAllowed, deadlineMinutes: deadline, allowedActors: shared.actors };
}

export function definitionOf(shared: ParsedSharedPart, base: DefinitionBase): NewService | null {
  const rules = createSlotRules({
    durationMinutes: shared.durationMinutes,
    preparationMinutes: shared.preparationMinutes,
    cleanupMinutes: shared.cleanupMinutes,
    stepMinutes: base.stepMinutes,
  });
  if (rules.isErr()) {
    return null;
  }
  return {
    name: shared.name,
    description: shared.description,
    category: shared.category,
    isActive: base.isActive,
    rules: rules.value,
    noticeMinutes: shared.noticeMinutes,
    horizonDays: shared.horizonDays,
    requirements: employeeRequirements(shared),
    cancellation: policyOf(base.isCancellationAllowed, shared, shared.cancelUntilMinutes),
    rescheduling: policyOf(base.isReschedulingAllowed, shared, shared.changeUntilMinutes),
    information: base.information,
    assignmentMode: base.assignmentMode,
    availability: base.availability,
    requiredDocuments: shared.documents,
    instructions: shared.instructions,
    internalNote: shared.internalNote,
    participantsPerBooking: base.participantsPerBooking,
    participantsPerSession: base.participantsPerSession,
    homeLocationId: base.homeLocationId,
    copiedFromLocationId: base.copiedFromLocationId,
  };
}

function sharedFields(service: NewService) {
  const {
    name,
    description,
    category,
    rules,
    noticeMinutes,
    horizonDays,
    requirements,
    cancellation,
    rescheduling,
    requiredDocuments,
    instructions,
    internalNote,
  } = service;
  return {
    name,
    description,
    category,
    rules,
    noticeMinutes,
    horizonDays,
    requirements,
    cancellation,
    rescheduling,
    requiredDocuments,
    instructions,
    internalNote,
  };
}

export function changesSharedPart(before: NewService, after: NewService): boolean {
  return !deepEqual(sharedFields(before), sharedFields(after));
}

export function withoutSettingVersion(setting: StoredServiceLocation): ServiceLocationSetting {
  return {
    locationId: setting.locationId,
    isActive: setting.isActive,
    isOnlineBookable: setting.isOnlineBookable,
    resources: setting.resources,
  };
}

export function copyOf(
  service: StoredService,
  origin: {
    readonly homeLocationId: StoredService['homeLocationId'];
    readonly copiedFromLocationId: StoredService['homeLocationId'];
  },
): NewService {
  return {
    ...omit(service, ['id', 'updatedAt', 'locations']),
    internalNote: null,
    isActive: true,
    homeLocationId: origin.homeLocationId,
    copiedFromLocationId: origin.copiedFromLocationId,
  };
}
