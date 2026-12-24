import {
  FieldErrorBag,
  conflictError,
  infrastructureError,
  notFoundError,
  rateLimitedError,
  validationError,
} from '@lib/errors';
import type {
  ConflictAppError,
  InfrastructureAppError,
  NotFoundAppError,
  RateLimitedAppError,
  ValidationAppError,
} from '@lib/errors';
import type { RateLimitFailure } from '@lib/rate-limit';

export const BOOKING_ERROR_CODES = {
  validationFailed: 'booking.validation_failed',
  invalidStateTransition: 'booking.invalid_state_transition',
  bookingExpired: 'booking.expired',
  holdNotExpired: 'booking.hold_not_expired',
  bookingNotStarted: 'booking.not_started',
  serviceInactive: 'booking.service_inactive',
  locationNotOffered: 'booking.location_not_offered',
  slotUnavailable: 'booking.slot_unavailable',
  assignmentIncomplete: 'booking.assignment_incomplete',
  alreadyAssigned: 'booking.already_assigned',
  notAssigned: 'booking.not_assigned',
  notEligible: 'booking.not_eligible',
  unassignNotAllowed: 'booking.unassign_not_allowed',
  bookingStarted: 'booking.started',
  cancellationNotAllowed: 'booking.cancellation_not_allowed',
  cancellationDeadlinePassed: 'booking.cancellation_deadline_passed',
  reschedulingNotAllowed: 'booking.rescheduling_not_allowed',
  reschedulingDeadlinePassed: 'booking.rescheduling_deadline_passed',
  reschedulingLimitReached: 'booking.rescheduling_limit_reached',
  resourceTaken: 'booking.resource_taken',
  capacityExceeded: 'booking.capacity_exceeded',
  bookingStale: 'booking.stale',
  bookingIdTaken: 'booking.id_taken',
  referenceTaken: 'booking.reference_taken',
  bookingNotFound: 'booking.not_found',
  persistenceFailed: 'booking.persistence_failed',
  websiteNotFound: 'booking.website_not_found',
  scheduleTooLarge: 'booking.schedule_too_large',
  serviceNotFound: 'booking.service_not_found',
  locationNotFound: 'booking.location_not_found',
  resourceNotFound: 'booking.resource_not_found',
  tooManyHolds: 'booking.too_many_holds',
  tooManyBookings: 'booking.too_many_bookings',
  rateLimited: 'booking.rate_limited',
  rateLimiterFailed: 'booking.rate_limiter_failed',
  notYourBooking: 'booking.not_your_booking',
  notClaimable: 'booking.not_claimable',
  timeZoneLocked: 'booking.time_zone_locked',
  locationImpactUnacknowledged: 'booking.location_impact_unacknowledged',
  locationStale: 'booking.location_stale',
  serviceStale: 'booking.service_stale',
  serviceSharedUnacknowledged: 'booking.service_shared_unacknowledged',
  serviceImpactUnresolved: 'booking.service_impact_unresolved',
  serviceAlreadyOffered: 'booking.service_already_offered',
  resourceStale: 'booking.resource_stale',
  resourceImpactUnacknowledged: 'booking.resource_impact_unacknowledged',
  employeeAlreadySetUp: 'booking.employee_already_set_up',
} as const;

export const BOOKING_VALIDATION_CODES = {
  dateRangeInvalid: 'booking.validation.date_range_invalid',
  dateRangeTooLong: 'booking.validation.date_range_too_long',
  durationInvalid: 'booking.validation.duration_invalid',
  bufferInvalid: 'booking.validation.buffer_invalid',
  slotIntervalInvalid: 'booking.validation.slot_interval_invalid',
  noticeInvalid: 'booking.validation.notice_invalid',
  horizonInvalid: 'booking.validation.horizon_invalid',
  requirementCountInvalid: 'booking.validation.requirement_count_invalid',
  tooMany: 'booking.validation.too_many',
  fieldRequired: 'booking.validation.field_required',
  textTooLong: 'booking.validation.text_too_long',
  idInvalid: 'booking.validation.id_invalid',
  referenceInvalid: 'booking.validation.reference_invalid',
  startInvalid: 'booking.validation.start_invalid',
  emailInvalid: 'booking.validation.email_invalid',
  limitInvalid: 'booking.validation.limit_invalid',
  nameInvalid: 'booking.validation.name_invalid',
  addressInvalid: 'booking.validation.address_invalid',
  timeZoneInvalid: 'booking.validation.time_zone_invalid',
  weekInvalid: 'booking.validation.week_invalid',
  timeRangeInvalid: 'booking.validation.time_range_invalid',
  timeRangesOverlap: 'booking.validation.time_ranges_overlap',
  breakOutsideHours: 'booking.validation.break_outside_hours',
  exceptionInvalid: 'booking.validation.exception_invalid',
  exceptionsOverlap: 'booking.validation.exceptions_overlap',
  coverageOverlap: 'booking.validation.coverage_overlap',
  categoryInvalid: 'booking.validation.category_invalid',
  descriptionInvalid: 'booking.validation.description_invalid',
  documentsInvalid: 'booking.validation.documents_invalid',
  instructionsInvalid: 'booking.validation.instructions_invalid',
  noteInvalid: 'booking.validation.note_invalid',
  actorsRequired: 'booking.validation.actors_required',
  noticeNotBeforeHorizon: 'booking.validation.notice_not_before_horizon',
  deadlineInvalid: 'booking.validation.deadline_invalid',
  resourceInvalid: 'booking.validation.resource_invalid',
  qualificationInvalid: 'booking.validation.qualification_invalid',
  adoptModeInvalid: 'booking.validation.adopt_mode_invalid',
  resourceTypeInvalid: 'booking.validation.resource_type_invalid',
  capacityInvalid: 'booking.validation.capacity_invalid',
  locationInvalid: 'booking.validation.location_invalid',
  serviceInvalid: 'booking.validation.service_invalid',
  hoursOutsideLocation: 'booking.validation.hours_outside_location',
} as const;

function bookingValidationFailed(fieldErrors: Record<string, string[]>): ValidationAppError {
  return validationError(
    BOOKING_ERROR_CODES.validationFailed,
    'The booking input is invalid.',
    fieldErrors,
  );
}

export function createBookingErrorBag(): FieldErrorBag {
  return new FieldErrorBag(bookingValidationFailed);
}

export function fieldValidationFailed(
  field: string,
  code: (typeof BOOKING_VALIDATION_CODES)[keyof typeof BOOKING_VALIDATION_CODES],
): ValidationAppError {
  return bookingValidationFailed({ [field]: [code] });
}

export function bookingConflict(
  code: (typeof BOOKING_ERROR_CODES)[Exclude<keyof typeof BOOKING_ERROR_CODES, 'validationFailed'>],
  message: string,
): ConflictAppError {
  return conflictError(code, message);
}

export function bookingNotFound(): NotFoundAppError {
  return notFoundError(BOOKING_ERROR_CODES.bookingNotFound, 'The booking does not exist.');
}

export function bookingDataInvalid(what: string): InfrastructureAppError {
  return infrastructureError(
    BOOKING_ERROR_CODES.persistenceFailed,
    'Booking data is not in the shape the rules expect.',
    new Error(what),
  );
}

export function serviceNotFound(): NotFoundAppError {
  return notFoundError(BOOKING_ERROR_CODES.serviceNotFound, 'The service does not exist.');
}

export function locationNotFound(): NotFoundAppError {
  return notFoundError(BOOKING_ERROR_CODES.locationNotFound, 'The location does not exist.');
}

export function resourceNotFound(): NotFoundAppError {
  return notFoundError(BOOKING_ERROR_CODES.resourceNotFound, 'The resource does not exist.');
}

export function tooManyHolds(): ConflictAppError {
  return conflictError(
    BOOKING_ERROR_CODES.tooManyHolds,
    'Too many reservations are open right now.',
  );
}

export function tooManyBookings(): ConflictAppError {
  return conflictError(
    BOOKING_ERROR_CODES.tooManyBookings,
    'There are too many bookings for this address.',
  );
}

export function fromRateLimitFailure(
  failure: RateLimitFailure,
): RateLimitedAppError | InfrastructureAppError {
  return failure.kind === 'rate_limited'
    ? rateLimitedError(
        BOOKING_ERROR_CODES.rateLimited,
        'Too many requests. Please wait a moment and try again.',
        failure.retryAfterSeconds,
      )
    : infrastructureError(
        BOOKING_ERROR_CODES.rateLimiterFailed,
        'The request limit could not be checked.',
        failure.cause,
      );
}

export function websiteNotFound(): NotFoundAppError {
  return notFoundError(BOOKING_ERROR_CODES.websiteNotFound, 'The website does not exist.');
}

export function scheduleTooLarge(): ConflictAppError {
  return conflictError(
    BOOKING_ERROR_CODES.scheduleTooLarge,
    'There are too many bookings in this period to answer; ask for a shorter one.',
  );
}

export function timeZoneLocked(): ConflictAppError {
  return conflictError(
    BOOKING_ERROR_CODES.timeZoneLocked,
    'The time zone of a location with upcoming bookings cannot be changed.',
  );
}

export function locationImpactUnacknowledged(): ConflictAppError {
  return conflictError(
    BOOKING_ERROR_CODES.locationImpactUnacknowledged,
    'The change affects existing bookings; review them before saving.',
  );
}

export function locationStale(): ConflictAppError {
  return conflictError(BOOKING_ERROR_CODES.locationStale, 'The location has changed.');
}

export function resourceStale(): ConflictAppError {
  return conflictError(BOOKING_ERROR_CODES.resourceStale, 'The resource has changed.');
}

export function resourceImpactUnacknowledged(): ConflictAppError {
  return conflictError(
    BOOKING_ERROR_CODES.resourceImpactUnacknowledged,
    'The change affects existing bookings; review them before saving.',
  );
}

export function employeeAlreadySetUp(): ConflictAppError {
  return conflictError(
    BOOKING_ERROR_CODES.employeeAlreadySetUp,
    'The member already has a calendar.',
  );
}

export function serviceStale(): ConflictAppError {
  return conflictError(BOOKING_ERROR_CODES.serviceStale, 'The service has changed.');
}

export function serviceSharedUnacknowledged(): ConflictAppError {
  return conflictError(
    BOOKING_ERROR_CODES.serviceSharedUnacknowledged,
    'The change applies to every location that offers the service.',
  );
}

export function serviceImpactUnresolved(): ConflictAppError {
  return conflictError(
    BOOKING_ERROR_CODES.serviceImpactUnresolved,
    'Every booking of the service needs a decision before it is closed.',
  );
}

export function serviceAlreadyOffered(): ConflictAppError {
  return conflictError(
    BOOKING_ERROR_CODES.serviceAlreadyOffered,
    'The service is already offered at this location.',
  );
}
