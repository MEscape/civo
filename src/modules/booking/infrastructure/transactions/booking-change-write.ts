import { BOOKING_ERROR_CODES as CODES } from '../../domain/errors/booking-errors';
import { asInstant, laterOf } from '../../domain/time/instant';
import { toAssignmentRows } from '../prisma/assignment-record-mapper';
import { toBookingChanges, toStatusRecord } from '../prisma/booking-record-mapper';
import { toRecordInstant, versionWindow } from '../prisma/instant-record-mapper';
import { assignmentsOf, bookingsOf } from '../prisma/tenant-ownership';

import { writeNotices } from './assignment-notices';
import { refused, reserve } from './write-outcome';

import type { WriteOutcome } from './write-outcome';
import type { BookingChange, NewBooking } from '../../domain/ports/booking.repository';
import type { WriteScope } from '../prisma/tenant-ownership';

export async function storeUnits(
  write: WriteScope,
  stored: NewBooking,
  units: Pick<BookingChange, 'notices' | 'actorId'> & { readonly pooled: ReadonlySet<string> },
): Promise<void> {
  // @owner-scope child Every unit row carries the websiteId of the booking stored just before.
  await write.tx.orm.public.BookingAssignment.createAll(
    toAssignmentRows(stored, write.scope.websiteId, units.pooled),
  );
  await writeNotices(write, stored.booking, units);
}

export async function writeBookingChange(
  write: WriteScope,
  change: BookingChange,
): Promise<WriteOutcome> {
  const { stored, expected, now } = change;
  const { tx, scope } = write;
  const stamp = laterOf(now, asInstant(expected.updatedAt + 1));
  const reservation = await reserve(write, stored, {
    checkOpenPool: change.reservesNewTime === true,
  });
  if (reservation.kind === 'refused') {
    return reservation;
  }

  const swapped = await bookingsOf(scope, tx)
    .where({
      id: stored.booking.id,
      status: toStatusRecord(expected.status),
    })
    .where((booking) => booking.updatedAt.gte(versionWindow(expected.updatedAt).from))
    .where((booking) => booking.updatedAt.lt(versionWindow(expected.updatedAt).until))
    .updateAndCount({ ...toBookingChanges(stored), updatedAt: toRecordInstant(stamp) });
  if (swapped === 0) {
    return refused(CODES.bookingStale, 'The booking has changed.');
  }

  await assignmentsOf(scope, tx).where({ bookingId: stored.booking.id }).deleteAndCount();
  await storeUnits(write, stored, { ...change, pooled: reservation.pooled });

  const identity = await bookingsOf(scope, tx)
    .where({ id: stored.booking.id })
    .select('reference')
    .first();
  if (identity === null) {
    return refused(CODES.bookingStale, 'The booking has changed.');
  }
  return {
    kind: 'stored',
    stored: {
      tenantId: scope.tenantId,
      booking: { ...stored.booking, updatedAt: stamp },
      placement: { ...stored.placement, reference: identity.reference },
    },
  };
}
