import type { ActorId } from '@modules/auth';

import type { BookableResourceId } from '../../domain/models/ids';
import type { BookingAuditLog } from '../../domain/ports/booking-audit-log.port';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { WithdrawnBooking } from '../../domain/ports/team.repository';

/** Records each booking an employee was withdrawn from. Called only after the change committed. */
export function recordWithdrawn(
  audit: BookingAuditLog,
  by: {
    readonly scope: BookingScope;
    readonly actorId: ActorId;
    readonly resourceId: BookableResourceId;
  },
  withdrawn: readonly WithdrawnBooking[],
): void {
  const { scope, actorId, resourceId } = by;
  for (const { bookingId, serviceId } of withdrawn) {
    audit.record({
      type: 'booking.unassigned',
      tenantId: scope.tenantId,
      websiteId: scope.websiteId,
      actorId,
      bookingId,
      serviceId,
      resourceId,
    });
  }
}
