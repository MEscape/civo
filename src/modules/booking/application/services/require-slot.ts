import type { ConflictAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResult } from '@lib/result';

import { BOOKING_ERROR_CODES as CODES, bookingConflict } from '../../domain/errors/booking-errors';
import { assessSlot } from '../../domain/scheduling/slot-engine';

import type { PlannedSlot, Scheduling } from '../../domain/scheduling/scheduling-types';
import type { Instant } from '../../domain/time/instant';

/** The appointment that starts at `start` with the resources it gets, or the refusal that the time is not available. */
export function requireSlot(
  scheduling: Scheduling,
  start: Instant,
): AppResult<PlannedSlot, ConflictAppError> {
  const assessment = assessSlot(scheduling, start);
  return assessment.kind === 'rejected'
    ? err(bookingConflict(CODES.slotUnavailable, 'The time is not available.'))
    : ok(assessment.slot);
}
