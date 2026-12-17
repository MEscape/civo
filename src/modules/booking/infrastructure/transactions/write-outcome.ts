import { conflictConstraint } from '@lib/db';
import type { ConflictAppError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { BOOKING_ERROR_CODES as CODES, bookingConflict } from '../../domain/errors/booking-errors';
import { heldResourceIds, isLiveStatus } from '../../domain/models/booking';

import { releaseExpiredHoldsOn } from './expired-holds';
import { hasOpenPoolCapacity } from './open-pool-capacity';
import { lockOpenPool, lockResources } from './resource-locks';
import { checkPlaces } from './resource-places';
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
  | { readonly kind: 'refused'; readonly error: ConflictAppError };

export const refused = (
  code: typeof CODES.capacityExceeded | typeof CODES.resourceTaken | typeof CODES.bookingStale,
  message: string,
): Extract<WriteOutcome, { kind: 'refused' }> => ({
  kind: 'refused',
  error: bookingConflict(code, message),
});

export type Reservation =
  | Extract<WriteOutcome, { kind: 'refused' }>
  | { readonly kind: 'reserved'; readonly pooled: ReadonlySet<string> };

const NOTHING_HELD: Reservation = { kind: 'reserved', pooled: new Set() };

export async function reserve(
  write: WriteScope,
  stored: NewBooking,
  options: { readonly checkOpenPool: boolean } = { checkOpenPool: true },
): Promise<Reservation> {
  if (!isLiveStatus(stored.booking.status)) {
    return NOTHING_HELD;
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

  const places = await checkPlaces(write, stored);
  if (places.isFull) {
    return refused(CODES.resourceTaken, 'Every place of a resource is taken for that time.');
  }
  if (options.checkOpenPool && touchesEmployees && !(await hasOpenPoolCapacity(write, stored))) {
    return refused(CODES.resourceTaken, 'Every eligible employee is taken for that time.');
  }
  return { kind: 'reserved', pooled: places.pooled };
}

export function settle(outcome: WriteOutcome): AppResultAsync<StoredBooking, BookingWriteError> {
  return outcome.kind === 'stored' ? okAsync(outcome.stored) : errAsync(outcome.error);
}
