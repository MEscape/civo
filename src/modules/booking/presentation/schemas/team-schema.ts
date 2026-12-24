import { z } from 'zod';

import {
  BOOKING_VALIDATION_CODES as CODES,
  LOCATION_LIMITS,
  SERVICE_LIMITS,
  MAX_COVERAGE_SPELLS,
} from '../../application/contracts/booking-constraints';
import { parseEmployeeCalendar } from '../../application/contracts/form-constraints';

import { idSchema } from './booking-fields-schema';
import { openingHoursSchema } from './location-schema';
import { ruleIssues, versionSchema } from './rule-issues-schema';

/** The most qualifications a request may carry; the rules hold the real limit. */
const QUALIFICATIONS_MAX = 50;

const addRuleIssues = ruleIssues(parseEmployeeCalendar);

const acknowledgeSchema = z.boolean({ message: CODES.limitInvalid });
const qualificationsSchema = z
  .array(z.string().max(SERVICE_LIMITS.qualificationMax, { message: CODES.qualificationInvalid }))
  .max(QUALIFICATIONS_MAX, { message: CODES.qualificationInvalid });

const calendarShape = z.object({ openingHours: openingHoursSchema });

/** One spell of cover as the form and the request carry it; the rules hold what it means. */
const coverageSchema = z
  .array(
    z.object({
      locationId: idSchema,
      from: z.string().max(LOCATION_LIMITS.dayMax),
      to: z.string().max(LOCATION_LIMITS.dayMax),
    }),
  )
  .max(MAX_COVERAGE_SPELLS, { message: CODES.tooMany });

/**
 * What the team actions accept. Shape and size are checked here; what the hours and absences mean is
 * checked by the very function the use case runs. Whether the week fits the location is only known
 * to the server, which answers at the day. The actions name the website; the employee's own requests
 * name no calendar.
 */
export const teamMemberFormSchema = calendarShape
  .extend({ qualifications: qualificationsSchema, coverage: coverageSchema })
  .superRefine(addRuleIssues);
export type TeamMemberFormValues = z.infer<typeof teamMemberFormSchema>;

export const updateTeamMemberSchema = calendarShape
  .extend({
    websiteId: idSchema,
    employeeId: idSchema,
    expectedVersion: versionSchema,
    qualifications: qualificationsSchema,
    coverage: coverageSchema,
    acknowledgeImpact: acknowledgeSchema,
  })
  .superRefine(addRuleIssues);

export const removeTeamMemberSchema = z.object({
  websiteId: idSchema,
  employeeId: idSchema,
  expectedVersion: versionSchema,
  acknowledgeImpact: acknowledgeSchema,
});

export const moveTeamMemberSchema = removeTeamMemberSchema.extend({ locationId: idSchema });

export const previewTeamMemberRemovalSchema = z.object({
  websiteId: idSchema,
  employeeId: idSchema,
});

export const saveOwnProfileSchema = calendarShape
  .extend({
    websiteId: idSchema,
    expectedVersion: versionSchema,
    acknowledgeImpact: acknowledgeSchema,
  })
  .superRefine(addRuleIssues);

export const previewTeamMemberChangeSchema = z.object({
  websiteId: idSchema,
  employeeId: idSchema,
  calendar: calendarShape.superRefine(addRuleIssues),
  coverage: coverageSchema.optional(),
});

export const previewOwnProfileChangeSchema = z.object({
  websiteId: idSchema,
  calendar: calendarShape.superRefine(addRuleIssues),
});

export const setUpTeamMemberSchema = z.object({
  websiteId: idSchema,
  actorId: idSchema,
  locationId: idSchema,
});
