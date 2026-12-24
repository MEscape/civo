import { compareIds } from '../../domain/models/ids';
import { formatInstantInZone } from '../../domain/time/instant-format';

import type { AffectedBooking } from '../../domain/impact/find-affected-bookings';
import type { TimeZone } from '../../domain/time/time-zone';
import type { BookingImpactView } from '../contracts/location-views';

/** A booking a change would leave without what it was made with, and the clock it is read on. */
export interface ImpactedBooking extends AffectedBooking {
  readonly zone: TimeZone;
}

export interface BookingImpact {
  readonly affected: readonly ImpactedBooking[];
  /** More bookings exist than were examined: treat the answer as incomplete. */
  readonly isTruncated: boolean;
}

export const NO_IMPACT: BookingImpact = { affected: [], isTruncated: false };

/** Whether a manager has to have seen the impact before the change may be saved. */
export function needsAcknowledgement({ affected, isTruncated }: BookingImpact): boolean {
  return affected.length > 0 || isTruncated;
}

export function toImpactView({ affected, isTruncated }: BookingImpact): BookingImpactView {
  return {
    affected: [...affected]
      .sort((a, b) => a.booking.start - b.booking.start || compareIds(a.booking.id, b.booking.id))
      .map(({ booking, zone, reason }) => ({
        bookingId: booking.id,
        serviceId: booking.serviceId,
        timeZone: zone,
        start: formatInstantInZone(booking.start, zone),
        end: formatInstantInZone(booking.end, zone),
        reason,
      })),
    isTruncated,
  };
}
