import { z } from 'zod';

import {
  BOOKING_VALIDATION_CODES as CODES,
  EXCEPTION_KINDS,
  LOCATION_LIMITS as LIMITS,
} from '../../application/contracts/booking-constraints';
import { parseLocationInput } from '../../application/contracts/form-constraints';

import { idSchema } from './booking-fields-schema';
import { ruleIssues, tooBig, versionSchema } from './rule-issues-schema';

/**
 * What the location actions accept. The shape and the size of untrusted text are checked here; what
 * the hours MEAN (a range that ends before it starts, ranges that overlap, a break outside the open
 * hours, an exception without hours) is checked by the very function the use case runs, so the form
 * shows the same message at the same field the server would refuse with. None of it names a
 * website or a person.
 */
const DAYS_PER_WEEK = 7;
const timeSchema = z.string().max(LIMITS.timeMax, tooBig(CODES.timeRangeInvalid));
const rangeSchema = z.object({ start: timeSchema, end: timeSchema });
const daySchema = z.object({
  intervals: z.array(rangeSchema).max(LIMITS.rangesPerDayMax, tooBig(CODES.tooMany)),
  breaks: z.array(rangeSchema).max(LIMITS.rangesPerDayMax, tooBig(CODES.tooMany)),
});
const dateSchema = z.string().max(LIMITS.dayMax, tooBig(CODES.exceptionInvalid));
const exceptionSchema = z.object({
  kind: z.enum(EXCEPTION_KINDS, { message: CODES.exceptionInvalid }),
  from: dateSchema,
  to: dateSchema,
  day: daySchema.optional(),
});

/** A week and its dated exceptions, as the hours editors send them: a location's hours, a resource's own. */
export const openingHoursSchema = z.object({
  weekly: z.array(daySchema).max(DAYS_PER_WEEK, tooBig(CODES.weekInvalid)),
  exceptions: z.array(exceptionSchema).max(LIMITS.exceptionsMax, tooBig(CODES.tooMany)),
});

const locationShapeSchema = z.object({
  name: z.string().max(LIMITS.nameMax, tooBig(CODES.nameInvalid)),
  address: z.string().max(LIMITS.addressMax, tooBig(CODES.addressInvalid)),
  timeZone: z.string().max(LIMITS.zoneMax, tooBig(CODES.timeZoneInvalid)),
  isActive: z.boolean({ message: CODES.limitInvalid }),
  openingHours: openingHoursSchema,
});

const addRuleIssues = ruleIssues(parseLocationInput);

export const locationInputSchema = locationShapeSchema.superRefine(addRuleIssues);

/** The values of the location form: what the schema reads, which is what the use case is sent. */
export type LocationFormValues = z.infer<typeof locationInputSchema>;

/** Creating a location names the website it is for; the form's own values do not. */
export const createLocationSchema = locationShapeSchema
  .extend({ websiteId: idSchema })
  .superRefine(addRuleIssues);

export const updateLocationSchema = locationShapeSchema
  .extend({
    websiteId: idSchema,
    locationId: idSchema,
    expectedVersion: versionSchema,
    acknowledgeImpact: z.boolean({ message: CODES.limitInvalid }),
  })
  .superRefine(addRuleIssues);

export const previewLocationChangeSchema = z.object({
  websiteId: idSchema,
  locationId: idSchema,
  location: locationInputSchema,
});
