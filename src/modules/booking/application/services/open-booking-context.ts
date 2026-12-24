import type { ConflictAppError, InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';
import { MS_PER_MINUTE, unique } from '@lib/utils';

import { SLOT_RULE_LIMITS } from '../../domain/scheduling/slot-rules';
import { asInstant } from '../../domain/time/instant';

import { readBlocking } from './blocking-reads';

import type { BookableService } from '../../domain/models/bookable-service';
import type { Booking } from '../../domain/models/booking';
import type { BookableResourceId, BookableServiceId } from '../../domain/models/ids';
import type { BookingScope, StoredBooking } from '../../domain/ports/booking.repository';
import type { Instant } from '../../domain/time/instant';
import type { BookingDependencies } from '../booking-dependencies';

export function servicesOfBookings(
  deps: Pick<BookingDependencies, 'services'>,
  scope: BookingScope,
  open: readonly StoredBooking[],
): AppResultAsync<ReadonlyMap<BookableServiceId, BookableService>, InfrastructureAppError> {
  const ids = unique(open.map(({ booking }) => booking.serviceId));
  return deps.services.findByIds(scope, ids);
}

export function blockingAround(
  deps: Pick<BookingDependencies, 'bookings'>,
  around: {
    readonly scope: BookingScope;
    readonly own: BookableResourceId;
    readonly open: readonly StoredBooking[];
    readonly now: Instant;
  },
): AppResultAsync<readonly Booking[], ConflictAppError | InfrastructureAppError> {
  const { scope, own, open, now } = around;
  const slack = SLOT_RULE_LIMITS.bufferMax * MS_PER_MINUTE;
  const span = {
    start: asInstant(Math.min(...open.map(({ booking }) => booking.occupied.start)) - slack),
    end: asInstant(Math.max(...open.map(({ booking }) => booking.occupied.end)) + slack),
  };
  return readBlocking(deps, scope, { span, now, resourceIds: [own] });
}
