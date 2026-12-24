import { z } from 'zod';

import {
  BOOKING_VALIDATION_CODES as CODES,
  RESOURCE_LIMITS as LIMITS,
} from '../../application/contracts/booking-constraints';
import { parseResourceInput } from '../../application/contracts/form-constraints';

import { idSchema } from './booking-fields-schema';
import { openingHoursSchema } from './location-schema';
import { ruleIssues, tooBig, versionSchema } from './rule-issues-schema';

const minutesSchema = z.number({ message: CODES.bufferInvalid });

/**
 * What the resource actions accept. The shape and the size of untrusted text are checked here; what
 * the values MEAN (places, buffers, hours, blocks) is checked by the very function the use case
 * runs, so the form shows the same message at the same field the server would refuse with. None of
 * it names a website or a person.
 */
const resourceShapeSchema = z.object({
  name: z.string().max(LIMITS.nameMax, tooBig(CODES.nameInvalid)),
  capacity: z.number({ message: CODES.capacityInvalid }),
  setupMinutes: minutesSchema,
  teardownMinutes: minutesSchema,
  internalNote: z.string().max(LIMITS.noteMax, tooBig(CODES.noteInvalid)),
  followsLocation: z.boolean({ message: CODES.limitInvalid }),
  openingHours: openingHoursSchema,
});

const addRuleIssues = ruleIssues(parseResourceInput);

const kindSchema = z.string().max(LIMITS.nameMax, tooBig(CODES.resourceTypeInvalid));

/** The values of the resource form: the kind is chosen once, when it is made. */
export const resourceFormSchema = resourceShapeSchema
  .extend({ type: kindSchema })
  .superRefine(addRuleIssues);
export type ResourceFormValues = z.infer<typeof resourceFormSchema>;

export const createResourceSchema = resourceShapeSchema
  .extend({ websiteId: idSchema, locationId: idSchema, type: kindSchema })
  .superRefine(addRuleIssues);

export const updateResourceSchema = resourceShapeSchema
  .extend({
    websiteId: idSchema,
    resourceId: idSchema,
    expectedVersion: versionSchema,
    acknowledgeImpact: z.boolean({ message: CODES.limitInvalid }),
  })
  .superRefine(addRuleIssues);

export const previewResourceChangeSchema = z.object({
  websiteId: idSchema,
  resourceId: idSchema,
  resource: resourceShapeSchema.superRefine(addRuleIssues),
});
