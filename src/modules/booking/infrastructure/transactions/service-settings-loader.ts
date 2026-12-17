import { linkedResourceIds } from '../prisma/service-location-record-mapper';
import { resourcesOf } from '../prisma/tenant-ownership';

import type { ResourceKind } from '../../domain/models/bookable-resource';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { ServiceLocationRecord } from '../prisma/service-location-record-mapper';
import type { Transaction } from '../prisma/tenant-ownership';

export async function loadResourceTypes(
  scope: BookingScope,
  records: readonly ServiceLocationRecord[],
  tx?: Transaction,
): Promise<Map<string, ResourceKind>> {
  const ids = linkedResourceIds(records);
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await resourcesOf(scope, tx)
    .where((resource) => resource.id.in(ids))
    .select('id', 'type')
    .all();
  return new Map(rows.map((row) => [row.id, row.type]));
}
