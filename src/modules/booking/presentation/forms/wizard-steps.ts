import type { LocationFormValues } from '../schemas/location-schema';
import type { FieldPath } from 'react-hook-form';

/** The steps of the location wizard, in order; the last one reviews and saves. */
export const WIZARD_STEPS = ['basics', 'hours', 'exceptions', 'services', 'review'] as const;
export type WizardStepKey = (typeof WIZARD_STEPS)[number];

/**
 * The steps a location walks through. Services are a step only for a new location and only where
 * some other location already has services to start from: there is nothing to choose otherwise.
 */
export function wizardStepsFor(hasServicesToOffer: boolean): readonly WizardStepKey[] {
  return hasServicesToOffer ? WIZARD_STEPS : WIZARD_STEPS.filter((step) => step !== 'services');
}

/** The fields a step shows, which are checked before the wizard moves on. */
export const FIELDS_OF_LOCATION_STEP: Readonly<
  Record<Exclude<WizardStepKey, 'review'>, ReadonlyArray<FieldPath<LocationFormValues>>>
> = {
  basics: ['name', 'address', 'timeZone', 'isActive'],
  hours: ['openingHours.weekly'],
  exceptions: ['openingHours.exceptions'],
  services: [],
};
