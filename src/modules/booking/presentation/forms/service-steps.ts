import type { ServiceFormValues } from '../schemas/service-schema';
import type { FieldPath } from 'react-hook-form';

/** The steps of the service wizard, in order; the last one reviews and saves. */
export const SERVICE_STEPS = ['general', 'timing', 'resources', 'rules', 'review'] as const;
export type ServiceStepKey = (typeof SERVICE_STEPS)[number];

/** The parts a service can be edited in, each a step of the wizard but the review. */
export type ServicePartKey = Exclude<ServiceStepKey, 'review'>;

/**
 * The steps a new service walks through. Resources are a step only where the location has any: a
 * resource cannot be made from inside the wizard without losing what was typed, so there is nothing
 * to choose in it, and no step to explain that.
 */
export function serviceStepsFor(hasResources: boolean): readonly ServiceStepKey[] {
  return hasResources ? SERVICE_STEPS : SERVICE_STEPS.filter((step) => step !== 'resources');
}

/** The parts in order. */
export const SERVICE_PARTS = SERVICE_STEPS.filter(
  (step): step is ServicePartKey => step !== 'review',
);

/** The fields a step shows, which are checked before the wizard moves on. */
export const FIELDS_OF_STEP: Readonly<
  Record<ServicePartKey, ReadonlyArray<FieldPath<ServiceFormValues>>>
> = {
  general: [
    'name',
    'description',
    'category',
    'documents',
    'instructions',
    'internalNote',
    'isOnlineBookable',
    'isActive',
  ],
  timing: ['durationMinutes', 'preparationMinutes', 'cleanupMinutes'],
  resources: ['resources'],
  rules: [
    'noticeMinutes',
    'horizonDays',
    'cancelUntilMinutes',
    'changeUntilMinutes',
    'actors',
    'employee',
    'qualification',
  ],
};

/** The part a field path belongs to: where a failed save has to take a wizard. */
export function partOfPath(path: string): ServicePartKey {
  const [field] = path.split('.');
  return (
    SERVICE_PARTS.find((part) => FIELDS_OF_STEP[part].some((own) => own === field)) ?? 'general'
  );
}
