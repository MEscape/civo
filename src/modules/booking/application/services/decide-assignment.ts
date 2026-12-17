import type {
  ConflictAppError,
  InfrastructureAppError,
  NotFoundAppError,
  ValidationAppError,
} from '@lib/errors';
import { err, ok, okAsync } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';

import { assessEligibility } from '../../domain/assignment/assignment-eligibility';
import {
  NO_UNIT,
  assignResource,
  findOpenUnit,
  replaceAssignment,
} from '../../domain/assignment/booking-assignment';
import {
  BOOKING_ERROR_CODES as CODES,
  BOOKING_VALIDATION_CODES,
  bookingConflict,
  fieldValidationFailed,
  resourceNotFound,
} from '../../domain/errors/booking-errors';
import { heldResourceIds } from '../../domain/models/booking';
import { parseBookableResourceId } from '../../domain/models/ids';

import { loadCandidates } from './assignment-candidates';

import type { BookableService, ServiceRequirement } from '../../domain/models/bookable-service';
import type { Booking } from '../../domain/models/booking';
import type { BookableResourceId } from '../../domain/models/ids';
import type { BookingLocationFacts } from '../../domain/ports/booking-location.repository';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { BookingDependencies } from '../booking-dependencies';
import type { SchedulingError } from './scheduling-context';

export type DecideAssignmentError =
  | ValidationAppError
  | NotFoundAppError
  | ConflictAppError
  | SchedulingError
  | InfrastructureAppError;

export interface AssignmentRequest {
  readonly scope: BookingScope;
  readonly booking: Booking;
  readonly service: BookableService;
  readonly location: BookingLocationFacts;
  readonly resourceId: BookableResourceId;
  readonly requirementIndex: number | undefined;
  readonly replaces: string | undefined;
  readonly now: Instant;
}

interface Target {
  readonly requirementIndex: number;
  readonly requirement: ServiceRequirement;
}

function targetOf(
  booking: Booking,
  requirements: readonly ServiceRequirement[],
  asked: number | undefined,
): AppResult<Target, ValidationAppError | ConflictAppError> {
  const requirementIndex =
    asked ?? requirements.findIndex((_, index) => findOpenUnit(booking, index) !== NO_UNIT);
  const requirement = requirements[requirementIndex];
  if (requirement !== undefined) {
    return ok({ requirementIndex, requirement });
  }
  return asked === undefined
    ? err(bookingConflict(CODES.alreadyAssigned, 'The booking has no open place to give.'))
    : err(fieldValidationFailed('requirementIndex', BOOKING_VALIDATION_CODES.idInvalid));
}

function replacedOf(
  replaces: string | undefined,
): AppResult<BookableResourceId | null, ValidationAppError> {
  return replaces === undefined ? ok(null) : parseBookableResourceId(replaces);
}

export function decideAssignment(
  deps: Pick<BookingDependencies, 'bookings' | 'resources'>,
  request: AssignmentRequest,
): AppResultAsync<Booking, DecideAssignmentError> {
  const { scope, booking, service, location, resourceId, now } = request;

  if (request.replaces === undefined && heldResourceIds(booking).includes(resourceId)) {
    return okAsync(booking);
  }
  return replacedOf(request.replaces)
    .andThen((replaced) => {
      const asked =
        request.requirementIndex ??
        booking.assignments.find((unit) => replaced !== null && unit.resourceId === replaced)
          ?.requirementIndex;
      return targetOf(booking, service.requirements, asked).map((target) => ({
        ...target,
        replaced,
      }));
    })
    .asyncAndThen(({ requirementIndex, requirement, replaced }) =>
      loadCandidates(deps, { scope, booking, requirement, location, now }).andThen((candidates) => {
        const candidate = candidates.find((found) => found.resource.id === resourceId);
        if (candidate === undefined) {
          return err(resourceNotFound());
        }
        const assessment = assessEligibility({
          now,
          booking,
          requirement,
          requirementIndex,
          candidate,
        });
        if (assessment.kind === 'ineligible') {
          return err(bookingConflict(CODES.notEligible, 'The employee cannot serve this booking.'));
        }
        return replaced === null
          ? assignResource({ booking, candidate: assessment.candidate, now })
          : replaceAssignment({ booking, replaced, candidate: assessment.candidate, now });
      }),
    );
}
