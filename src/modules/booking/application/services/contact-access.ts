import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { WebsiteId } from '../../domain/models/ids';
import type { BookingAccess } from '../../domain/ports/booking-access.port';

export function mayContactCustomers(
  access: BookingAccess,
  websiteId: WebsiteId,
): AppResultAsync<boolean, InfrastructureAppError> {
  return access.checkWebsitePermission('booking.manage', websiteId);
}
