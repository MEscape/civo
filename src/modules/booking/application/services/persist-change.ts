import type { ActorId } from '@modules/auth';

import type { AppResultAsync } from '@lib/result';

import { BOOKING_ERROR_CODES as CODES } from '../../domain/errors/booking-errors';
import { assignmentNoticesOf } from '../../domain/models/actor-message';

import type { Booking } from '../../domain/models/booking';
import type { BookableServiceId } from '../../domain/models/ids';
import type { BookingEvent } from '../../domain/ports/booking-audit-log.port';
import type {
  BookingRepository,
  BookingScope,
  BookingWriteError,
  StoredBooking,
} from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { BookingDependencies, BookingFlowDependencies } from '../booking-dependencies';

type Stores = Pick<BookingDependencies | BookingFlowDependencies, 'bookings' | 'audit'>;

export function saveChange(
  deps: { readonly bookings: Pick<BookingRepository, 'save'> },
  change: {
    readonly scope: BookingScope;
    readonly before: StoredBooking;
    readonly next: Booking;
    readonly now: Instant;
    readonly actorId?: ActorId;
  },
): AppResultAsync<StoredBooking, BookingWriteError> {
  const { scope, before, next, now, actorId } = change;
  const reservesNewTime =
    before.booking.start !== next.start ||
    before.booking.end !== next.end ||
    before.booking.occupied.start !== next.occupied.start ||
    before.booking.occupied.end !== next.occupied.end;

  return deps.bookings.save(scope, {
    stored: { ...before, booking: next },
    expected: { status: before.booking.status, updatedAt: before.booking.updatedAt },
    now,
    notices: assignmentNoticesOf(before.booking, next),
    reservesNewTime,
    ...(actorId === undefined ? {} : { actorId }),
  });
}

const LOST_RACE: readonly string[] = [
  CODES.resourceTaken,
  CODES.capacityExceeded,
  CODES.bookingStale,
  CODES.referenceTaken,
  CODES.bookingIdTaken,
];

type ConflictStage = Extract<BookingEvent, { type: 'booking.conflict_detected' }>['stage'];

export function recordLostRace<E extends { readonly code: string }>(
  deps: Pick<Stores, 'audit'>,
  lost: {
    readonly scope: BookingScope;
    readonly serviceId: BookableServiceId;
    readonly stage: ConflictStage;
  },
): (error: E) => E {
  const { scope, serviceId, stage } = lost;
  return (error) => {
    if (LOST_RACE.includes(error.code)) {
      deps.audit.record({
        type: 'booking.conflict_detected',
        tenantId: scope.tenantId,
        websiteId: scope.websiteId,
        serviceId,
        stage,
        errorCode: error.code,
      });
    }
    return error;
  };
}
