import { z } from 'zod';

import {
  BOOKING_ID_MAX_LENGTH,
  BOOKING_INPUT_LIMITS,
} from '../../application/contracts/booking-constraints';
import { BOOKING_LIST_STATES } from '../../application/contracts/booking-inputs';

import { dayParam, pageParams, param, textParam } from './list-params-schema';

import type { RawParams } from './list-params-schema';
import type { BookingListState } from '../../application/contracts/booking-inputs';

/** The views of the calendar; the first is what an address without one shows. */
export const CALENDAR_VIEWS = ['week', 'day', 'month', 'list'] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

/** What the addresses of the bookings list and the calendar share. */
export interface BookingFilterParams {
  readonly from: string | undefined;
  readonly to: string | undefined;
  readonly state: BookingListState | undefined;
  readonly locationId: string | undefined;
  readonly serviceId: string | undefined;
  /** An employee (or another resource) the bookings are held by. */
  readonly resourceId: string | undefined;
  readonly reference: string | undefined;
}

export interface BookingListParams extends BookingFilterParams {
  /** The booking whose details the side panel shows. */
  readonly bookingId: string | undefined;
  /** As the address carries it: untrusted, resolved and clamped by the use case. */
  readonly page: { readonly page: unknown; readonly pageSize: unknown };
}

export interface CalendarParams extends BookingFilterParams {
  readonly view: CalendarView;
  /** The day the shown period contains; today when absent. */
  readonly date: string | undefined;
}

const id = textParam(BOOKING_ID_MAX_LENGTH);

const paramsSchema = z.object({
  from: dayParam,
  to: dayParam,
  date: dayParam,
  state: param(z.enum(BOOKING_LIST_STATES)),
  location: id,
  service: id,
  resource: id,
  booking: id,
  q: textParam(BOOKING_INPUT_LIMITS.referenceMax),
  view: param(z.enum(CALENDAR_VIEWS)),
  ...pageParams,
});

function filtersOf(parsed: z.infer<typeof paramsSchema>): BookingFilterParams {
  return {
    from: parsed.from,
    to: parsed.to,
    state: parsed.state,
    locationId: parsed.location,
    serviceId: parsed.service,
    resourceId: parsed.resource,
    reference: parsed.q,
  };
}

/** What the address of the bookings list asks for, read without trusting it. */
export function parseBookingListParams(raw: RawParams): BookingListParams {
  const parsed = paramsSchema.parse(raw);
  return {
    ...filtersOf(parsed),
    bookingId: parsed.booking,
    page: { page: parsed.page, pageSize: parsed.pageSize },
  };
}

/** What the address of the calendar asks for, read without trusting it. */
export function parseCalendarParams(raw: RawParams): CalendarParams {
  const parsed = paramsSchema.parse(raw);
  return { ...filtersOf(parsed), view: parsed.view ?? 'week', date: parsed.date };
}
