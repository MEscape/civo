import { z } from 'zod';

import {
  BOOKING_ID_MAX_LENGTH,
  BOOKING_VALIDATION_CODES as CODES,
} from '../../application/contracts/booking-constraints';
import { MAX_PREFERRED_SERVICES, PARTS_OF_DAY } from '../../application/contracts/employee-inputs';
import { FIT_LEVEL_TABS } from '../forms/open-bookings';
import { MINUTES_PER_DAY } from '../forms/week/time';

import { idSchema } from './booking-fields-schema';
import { dayParam, pageParams, param, textParam } from './list-params-schema';

import type { RawParams } from './list-params-schema';

const minuteSchema = z
  .number({ message: CODES.timeRangeInvalid })
  .int({ message: CODES.timeRangeInvalid })
  .min(0, { message: CODES.timeRangeInvalid })
  .max(MINUTES_PER_DAY, { message: CODES.timeRangeInvalid });

/** What the preferences form edits; the server checks that every id is one of the website's. The website is not a field of it. */
export const preferencesFormSchema = z.object({
  serviceIds: z.array(idSchema).max(MAX_PREFERRED_SERVICES, { message: CODES.tooMany }),
  window: z
    .object({ startMinute: minuteSchema, endMinute: minuteSchema })
    .refine(({ startMinute, endMinute }) => startMinute < endMinute, {
      message: CODES.timeRangeInvalid,
      path: ['endMinute'],
    })
    .nullable(),
});

export type SavePreferencesValues = z.infer<typeof preferencesFormSchema>;

export const savePreferencesSchema = preferencesFormSchema.extend({ websiteId: idSchema });

/** One message, or (`null`) every unread one. */
export const markMessagesReadSchema = z.object({
  websiteId: idSchema,
  messageId: idSchema.nullable(),
});

const SEARCH_MAX = 120;

const dayPlanParams = z.object({ date: dayParam });

const openParams = z.object({
  date: dayParam,
  location: textParam(BOOKING_ID_MAX_LENGTH),
  part: param(z.enum(PARTS_OF_DAY)),
  fit: param(z.enum(FIT_LEVEL_TABS)),
  q: textParam(SEARCH_MAX),
  page: pageParams.page,
});

const messagesParams = z.object({ page: pageParams.page });

/** The day of the plan the address asks for; anything that is not a day is today. */
export function parseDayPlanParams(raw: RawParams): { readonly date?: string | undefined } {
  return dayPlanParams.parse(raw);
}

export type OpenListParams = z.infer<typeof openParams>;

/** The filters of the open bookings as the address carries them; what does not fit is no filter. */
export function parseOpenListParams(raw: RawParams): OpenListParams {
  return openParams.parse(raw);
}

/** The page of the inbox; resolved and bounded by the use case. */
export function parseMessagesParams(raw: RawParams): { readonly page: number | undefined } {
  const page = Number(messagesParams.parse(raw).page);
  return { page: Number.isSafeInteger(page) && page >= 1 ? page : undefined };
}
