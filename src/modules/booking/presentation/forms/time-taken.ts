import { BOOKING_ERROR_CODES as CODES } from '../../application/contracts/booking-constraints';

const TAKEN: ReadonlySet<string> = new Set([
  CODES.slotUnavailable,
  CODES.resourceTaken,
  CODES.capacityExceeded,
  // The employee the time was reserved with has left meanwhile.
  CODES.assignmentIncomplete,
]);

/** Whether a refusal means that the time can no longer be had: the times on screen are read again. */
export const isTimeTaken = (code: string) => TAKEN.has(code);
