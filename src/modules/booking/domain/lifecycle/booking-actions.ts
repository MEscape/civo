import type { ConflictAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResult } from '@lib/result';

import { BOOKING_ERROR_CODES, bookingConflict } from '../errors/booking-errors';

import type { Booking, BookingStatus } from '../models/booking';

export const BOOKING_ACTIONS = [
  'confirm',
  'expire',
  'cancel',
  'reschedule',
  'complete',
  'mark-no-show',
  'assign',
  'unassign',
] as const;
export type BookingAction = (typeof BOOKING_ACTIONS)[number];

export const ACTIONS_BY_STATUS: Readonly<Record<BookingStatus, readonly BookingAction[]>> = {
  held: ['confirm', 'expire', 'cancel'],
  confirmed: ['cancel', 'reschedule', 'complete', 'mark-no-show', 'assign', 'unassign'],
  cancelled: [],
  completed: [],
  no_show: [],
  expired: [],
};

export function isActionAllowed(status: BookingStatus, action: BookingAction): boolean {
  return ACTIONS_BY_STATUS[status].includes(action);
}

export function requireAction(
  booking: Booking,
  action: BookingAction,
): AppResult<true, ConflictAppError> {
  return isActionAllowed(booking.status, action)
    ? ok(true)
    : err(
        bookingConflict(
          BOOKING_ERROR_CODES.invalidStateTransition,
          `The action "${action}" is not possible for a ${booking.status} booking.`,
        ),
      );
}
