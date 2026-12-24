import type { ConflictAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResult } from '@lib/result';

import { BOOKING_ERROR_CODES as CODES, bookingConflict } from '../errors/booking-errors';
import { isActionAllowed, requireAction } from '../lifecycle/booking-actions';
import { hasStarted } from '../lifecycle/booking-lifecycle';
import { hasOpenUnits, isBlocking } from '../models/booking';

import { assessEligibility } from './assignment-eligibility';

import type { AssignmentCandidate, EligibleCandidate } from './assignment-eligibility';
import type { BookableService } from '../models/bookable-service';
import type { Assignment, Booking } from '../models/booking';
import type { BookableResourceId } from '../models/ids';
import type { Instant } from '../time/instant';

/** Whether a booking still waits for a resource. Not a status: the lifecycle knows nothing of it. */
export type AssignmentState = 'open' | 'assigned';

export function assignmentStateOf(booking: Booking): AssignmentState {
  return hasOpenUnits(booking) ? 'open' : 'assigned';
}

export function holdsUnitOf(
  booking: Booking,
  requirementIndex: number,
  resourceId: BookableResourceId,
): boolean {
  return booking.assignments.some(
    (unit) => unit.requirementIndex === requirementIndex && unit.resourceId === resourceId,
  );
}

export const NO_UNIT = -1;

export function findOpenUnit(booking: Booking, requirementIndex: number): number {
  return booking.assignments.findIndex(
    (unit) => unit.requirementIndex === requirementIndex && unit.resourceId === null,
  );
}

/** The place of the first requirement that still waits for a resource; `NO_UNIT` when none does. */
export function firstOpenRequirement(booking: Booking, requirements: readonly unknown[]): number {
  return requirements.findIndex((_, index) => findOpenUnit(booking, index) !== NO_UNIT);
}

/**
 * Finds the first open requirement unit of `booking` that `candidate` is eligible to claim.
 * Shared by `ClaimBooking` and `GetOpenBookings` so offered bookings and claim execution never diverge.
 */
export function findClaimableCandidate(input: {
  readonly booking: Booking;
  readonly service: BookableService;
  readonly candidate: AssignmentCandidate;
  readonly now: Instant;
}): EligibleCandidate | null {
  const { booking, service, candidate, now } = input;
  for (const [requirementIndex, requirement] of service.requirements.entries()) {
    if (findOpenUnit(booking, requirementIndex) === NO_UNIT) {
      continue;
    }
    const assessment = assessEligibility({
      now,
      booking,
      requirement,
      requirementIndex,
      candidate,
    });
    if (assessment.kind === 'eligible') {
      return assessment.candidate;
    }
  }
  return null;
}

export type ReleaseDenial = 'not-assigned' | 'booking-started' | 'unassign-not-allowed';

export type ReleasePlan =
  | { readonly kind: 'release'; readonly index: number }
  | { readonly kind: 'denied'; readonly denial: ReleaseDenial };

export interface ReleaseInput {
  readonly booking: Booking;
  readonly service: BookableService;
  readonly resourceId: BookableResourceId;
  readonly now: Instant;
}

export function planRelease({ booking, service, resourceId, now }: ReleaseInput): ReleasePlan {
  const index = booking.assignments.findIndex((unit) => unit.resourceId === resourceId);
  const unit = booking.assignments[index];
  if (unit === undefined) {
    return { kind: 'denied', denial: 'not-assigned' };
  }
  if (hasStarted(booking, now)) {
    return { kind: 'denied', denial: 'booking-started' };
  }
  const isFixed = service.assignmentMode === 'automatic' || unit.resourceType !== 'employee';
  return isFixed ? { kind: 'denied', denial: 'unassign-not-allowed' } : { kind: 'release', index };
}

export function assignmentChangesOf(
  booking: Booking,
  service: BookableService,
  now: Instant,
): { readonly mayReplace: boolean; readonly mayRemove: boolean } {
  const mayReplace = isActionAllowed(booking.status, 'assign') && !hasStarted(booking, now);
  return { mayReplace, mayRemove: mayReplace && service.assignmentMode !== 'automatic' };
}

function changeUnit(
  booking: Booking,
  index: number,
  change: (unit: Assignment) => Assignment,
): Booking {
  return {
    ...booking,
    assignments: booking.assignments.map((unit, position) =>
      position === index ? change(unit) : unit,
    ),
  };
}

export interface AssignInput {
  readonly booking: Booking;
  readonly candidate: EligibleCandidate;
  readonly now: Instant;
}

export function assignResource(input: AssignInput): AppResult<Booking, ConflictAppError> {
  const { booking, candidate, now } = input;
  const allowed = requireAction(booking, 'assign');
  if (allowed.isErr()) {
    return err(allowed.error);
  }
  if (candidate.bookingId !== booking.id) {
    return err(
      bookingConflict(CODES.notEligible, 'The candidate was checked for another booking.'),
    );
  }
  const resourceId = candidate.resource.id;
  if (holdsUnitOf(booking, candidate.requirementIndex, resourceId)) {
    return ok(booking);
  }
  const index = findOpenUnit(booking, candidate.requirementIndex);
  if (index === NO_UNIT) {
    return err(bookingConflict(CODES.alreadyAssigned, 'The booking has already been taken.'));
  }
  return ok({
    ...changeUnit(booking, index, (unit) => ({ ...unit, resourceId })),
    updatedAt: now,
  });
}

const RELEASE_REFUSALS = {
  'not-assigned': [CODES.notAssigned, 'The resource is not on this booking.'],
  'booking-started': [CODES.bookingStarted, 'The appointment has begun; who serves it stays.'],
  'unassign-not-allowed': [CODES.unassignNotAllowed, 'This assignment cannot be handed back.'],
} as const satisfies Record<ReleaseDenial, readonly [string, string]>;

function refusal(denial: ReleaseDenial): ConflictAppError {
  const [code, message] = RELEASE_REFUSALS[denial];
  return bookingConflict(code, message);
}

export function releaseAssignment(input: ReleaseInput): AppResult<Booking, ConflictAppError> {
  const { booking, now } = input;
  const allowed = requireAction(booking, 'unassign');
  if (allowed.isErr()) {
    return err(allowed.error);
  }
  const plan = planRelease(input);
  if (plan.kind === 'denied') {
    return err(refusal(plan.denial));
  }
  return ok({
    ...changeUnit(booking, plan.index, (unit) => ({ ...unit, resourceId: null })),
    updatedAt: now,
  });
}

/**
 * Takes a resource that is no longer there off a booking that has not begun: a confirmed one, or a
 * time a visitor is still reserving, which would otherwise be confirmed with it. `null` when there is
 * nothing to take off.
 */
export function withdrawResource(
  booking: Booking,
  resourceId: BookableResourceId,
  now: Instant,
): Booking | null {
  const isHeld = booking.assignments.some((unit) => unit.resourceId === resourceId);
  if (!isHeld || !isBlocking(booking, now) || hasStarted(booking, now)) {
    return null;
  }
  return {
    ...booking,
    assignments: booking.assignments.map((unit) =>
      unit.resourceId === resourceId ? { ...unit, resourceId: null } : unit,
    ),
    updatedAt: now,
  };
}

export interface ReplaceInput {
  readonly booking: Booking;
  readonly replaced: BookableResourceId;
  readonly candidate: EligibleCandidate;
  readonly now: Instant;
}

export function replaceAssignment(input: ReplaceInput): AppResult<Booking, ConflictAppError> {
  const { booking, replaced, candidate, now } = input;
  const allowed = requireAction(booking, 'assign');
  if (allowed.isErr()) {
    return err(allowed.error);
  }
  if (hasStarted(booking, now)) {
    return err(refusal('booking-started'));
  }
  if (candidate.bookingId !== booking.id) {
    return err(
      bookingConflict(CODES.notEligible, 'The candidate was checked for another booking.'),
    );
  }
  const { requirementIndex } = candidate;
  const resourceId = candidate.resource.id;
  const index = booking.assignments.findIndex(
    (unit) => unit.requirementIndex === requirementIndex && unit.resourceId === replaced,
  );
  if (holdsUnitOf(booking, requirementIndex, resourceId)) {
    return index === NO_UNIT
      ? ok(booking)
      : err(bookingConflict(CODES.notEligible, 'The candidate already serves this booking.'));
  }
  if (index === NO_UNIT) {
    return err(refusal('not-assigned'));
  }
  return ok({
    ...changeUnit(booking, index, (unit) => ({ ...unit, resourceId })),
    updatedAt: now,
  });
}
