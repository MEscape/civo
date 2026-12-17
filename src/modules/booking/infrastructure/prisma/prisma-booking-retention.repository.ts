import { createPersistenceFailures, db } from '@lib/db';
import type { InfrastructureAppError } from '@lib/errors';
import { fromThrowableAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { BOOKING_ERROR_CODES as CODES } from '../../domain/errors/booking-errors';

import { toRetentionOutcome } from './booking-retention-record-mapper';
import { toRecordInstant } from './instant-record-mapper';

import type {
  BookingRetentionRepository,
  RetentionOutcome,
} from '../../domain/ports/booking-retention.repository';
import type { Instant } from '../../domain/time/instant';

const failures = createPersistenceFailures({
  module: 'booking.persistence',
  code: CODES.persistenceFailed,
  subject: 'Booking retention',
});

export class PrismaBookingRetentionRepository implements BookingRetentionRepository {
  /** @owner-scope platform Retention removes expired data across every website. */
  deleteEndedBefore(cutoff: Instant): AppResultAsync<RetentionOutcome, InfrastructureAppError> {
    return fromThrowableAsync(async () => {
      const stamp = toRecordInstant(cutoff);
      return db.transaction(async (tx) => {
        const bookings = await tx.orm.public.Booking.where((booking) =>
          booking.end.lt(stamp),
        ).deleteAndCount();
        const messages = await tx.orm.public.ActorMessage.where((message) =>
          message.createdAt.lt(stamp),
        ).deleteAndCount();
        return toRetentionOutcome(bookings, messages);
      });
    }, failures.infraOnly('deleteEndedBefore'));
  }
}

export const prismaBookingRetentionRepository = new PrismaBookingRetentionRepository();
