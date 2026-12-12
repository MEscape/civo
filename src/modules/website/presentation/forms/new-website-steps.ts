import type { NewWebsite } from '../schemas/new-website-schema';
import type { NewWebsiteStep } from '../schemas/new-website-step-schema';

export { NEW_WEBSITE_STEPS, parseNewWebsiteStep } from '../schemas/new-website-step-schema';
export type { NewWebsiteStep } from '../schemas/new-website-step-schema';

export const NEW_WEBSITE_STEP_LABELS = {
  basics: 'createForm.steps.basics',
  template: 'createForm.steps.template',
  review: 'createForm.steps.review',
} as const satisfies Record<NewWebsiteStep, string>;

export const NEW_WEBSITE_STEP_FIELDS = {
  basics: ['name', 'slug', 'legal'],
  template: ['templateKey'],
  review: [],
} as const satisfies Record<NewWebsiteStep, ReadonlyArray<keyof NewWebsite>>;
