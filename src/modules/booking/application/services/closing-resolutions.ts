import type { ConflictAppError, ValidationAppError } from '@lib/errors';
import { err, ok } from '@lib/result';
import type { AppResult } from '@lib/result';
import { unique } from '@lib/utils';

import {
  BOOKING_VALIDATION_CODES as CODES,
  fieldValidationFailed,
  serviceImpactUnresolved,
} from '../../domain/errors/booking-errors';
import { cancelBooking } from '../../domain/lifecycle/booking-lifecycle';
import { assignmentNoticesOf } from '../../domain/models/actor-message';
import { parseBookingId } from '../../domain/models/ids';
import { SERVICE_RESOLUTIONS } from '../contracts/booking-constraints';

import type { BookingId } from '../../domain/models/ids';
import type { StoredService } from '../../domain/models/stored-service';
import type { BookingChange, StoredBooking } from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { ServiceResolution } from '../contracts/booking-constraints';
import type { ServiceResolutionInput } from '../contracts/service-inputs';

export function parseResolutions(
  raw: readonly ServiceResolutionInput[],
): AppResult<ReadonlyMap<BookingId, ServiceResolution>, ValidationAppError> {
  const decided = new Map<BookingId, ServiceResolution>();
  for (const [index, { bookingId, kind }] of raw.entries()) {
    const id = parseBookingId(bookingId);
    const resolution = SERVICE_RESOLUTIONS.find((candidate) => candidate === kind);
    if (id.isErr() || resolution === undefined) {
      return err(fieldValidationFailed(`resolutions.${index}`, CODES.idInvalid));
    }
    decided.set(id.value, resolution);
  }
  return ok(decided);
}

function asClosing(service: StoredService): StoredService {
  return {
    ...service,
    cancellation: {
      ...service.cancellation,
      isAllowed: true,
      allowedActors: unique([...service.cancellation.allowedActors, 'manager']),
    },
  };
}

export function cancellationsFor(request: {
  readonly service: StoredService;
  readonly bookings: readonly StoredBooking[];
  readonly isTruncated: boolean;
  readonly decided: ReadonlyMap<BookingId, ServiceResolution>;
  readonly now: Instant;
}): AppResult<
  { readonly changes: readonly BookingChange[]; readonly leftOpen: number },
  ConflictAppError
> {
  const { service, bookings, isTruncated, decided, now } = request;
  if (isTruncated || bookings.some(({ booking }) => !decided.has(booking.id))) {
    return err(serviceImpactUnresolved());
  }
  const closingService = asClosing(service);
  const changes: BookingChange[] = [];
  for (const stored of bookings) {
    if (decided.get(stored.booking.id) === 'cancel') {
      const cancelled = cancelBooking({
        booking: stored.booking,
        service: closingService,
        actor: 'manager',
        now,
      });
      if (cancelled.isErr()) {
        return err(cancelled.error);
      }
      changes.push({
        stored: { ...stored, booking: cancelled.value },
        expected: { status: stored.booking.status, updatedAt: stored.booking.updatedAt },
        now,
        notices: assignmentNoticesOf(stored.booking, cancelled.value),
      });
    }
  }
  return ok({ changes, leftOpen: bookings.length - changes.length });
}
