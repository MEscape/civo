import { conflictConstraint } from '@lib/db';
import type { ConflictAppError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { BOOKING_ERROR_CODES as CODES, bookingConflict } from '../../domain/errors/booking-errors';
import { heldResourceIds, isLiveStatus } from '../../domain/models/booking';

import { areEmployeesWorking } from './employee-presence';
import { releaseExpiredHoldsOn } from './expired-holds';
import { hasOpenPoolCapacity } from './open-pool-capacity';
import { lockOpenPool, lockResources } from './resource-locks';
import { isAnyResourceFull } from './resource-places';
import { checkSession } from './session-capacity';

import type {
  BookingWriteError,
  NewBooking,
  StoredBooking,
} from '../../domain/ports/booking.repository';
import type { WriteScope } from '../prisma/tenant-ownership';

const CONSTRAINTS = {
  reference: 'Booking_reference_key',
  id: 'Booking_pkey',
} as const;

export function conflictOf(thrown: unknown): ConflictAppError {
  const constraint = conflictConstraint(thrown);
  if (constraint === CONSTRAINTS.id) {
    return bookingConflict(CODES.bookingIdTaken, 'This booking request was already processed.');
  }
  if (constraint === CONSTRAINTS.reference) {
    return bookingConflict(CODES.referenceTaken, 'The booking reference is already in use.');
  }
  return bookingConflict(CODES.resourceTaken, 'A resource is already taken for that time.');
}

export type WriteOutcome =
  | { readonly kind: 'stored'; readonly stored: StoredBooking }
  | { readonly kind: 'refused'; readonly error: BookingWriteError };

type Refusal = Extract<WriteOutcome, { kind: 'refused' }>;

export const refused = (
  code: typeof CODES.capacityExceeded | typeof CODES.resourceTaken | typeof CODES.bookingStale,
  message: string,
): Refusal => ({
  kind: 'refused',
  error: bookingConflict(code, message),
});

/** Why the employees do not allow the booking: one named is not there, or too few are left for all. */
async function refuseForEmployees(
  write: WriteScope,
  stored: NewBooking,
  checkOpenPool: boolean,
): Promise<Refusal | null> {
  const working = await areEmployeesWorking(write, stored.booking);
  if (working.isErr()) {
    return { kind: 'refused', error: working.error };
  }
  if (!working.value) {
    return refused(CODES.resourceTaken, 'An employee is not there at that time any more.');
  }
  if (!checkOpenPool) {
    return null;
  }
  const capacity = await hasOpenPoolCapacity(write, stored);
  if (capacity.isErr()) {
    return { kind: 'refused', error: capacity.error };
  }
  return capacity.value
    ? null
    : refused(CODES.resourceTaken, 'Every eligible employee is taken for that time.');
}

/** Locks what the booking holds and checks that it may; the refusal, or `null` when it may be stored. */
export async function reserve(
  write: WriteScope,
  stored: NewBooking,
  options: { readonly checkOpenPool: boolean } = { checkOpenPool: true },
): Promise<Refusal | null> {
  if (!isLiveStatus(stored.booking.status)) {
    return null;
  }
  const touchesEmployees = stored.booking.assignments.some(
    (unit) => unit.resourceType === 'employee',
  );
  if (options.checkOpenPool && touchesEmployees) {
    await lockOpenPool(write, stored.booking.locationId);
  }
  const resourceIds = heldResourceIds(stored.booking);
  await lockResources(write, resourceIds);

  const refusal = await checkSession(write, stored);
  if (refusal === 'capacity-exceeded') {
    return refused(CODES.capacityExceeded, 'The session has no places left.');
  }
  if (refusal === 'session-split') {
    return refused(CODES.resourceTaken, 'The session is already held on other resources.');
  }
  await releaseExpiredHoldsOn(write, resourceIds, stored.booking.occupied);

  if (await isAnyResourceFull(write, stored)) {
    return refused(CODES.resourceTaken, 'Every place of a resource is taken for that time.');
  }
  return touchesEmployees ? refuseForEmployees(write, stored, options.checkOpenPool) : null;
}

export function settle(outcome: WriteOutcome): AppResultAsync<StoredBooking, BookingWriteError> {
  return outcome.kind === 'stored' ? okAsync(outcome.stored) : errAsync(outcome.error);
}
