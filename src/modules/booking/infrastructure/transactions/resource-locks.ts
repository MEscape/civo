import { advisoryLock } from '@lib/db';
import { unique } from '@lib/utils';

import { compareIds } from '../../domain/models/ids';

import type { BookingLocationId } from '../../domain/models/ids';
import type { WriteScope } from '../prisma/tenant-ownership';

/**
 * Serializes writers touching the employee pool of one location when unassigned (`open`/`manual`)
 * employee units are created or compete with committed employee assignments. Always acquired BEFORE
 * `lockResources` to preserve a strict global lock order and prevent deadlocks.
 */
export async function lockOpenPool(
  { tx, scope }: WriteScope,
  locationId: BookingLocationId,
): Promise<void> {
  await advisoryLock(tx, `booking-open-pool:${scope.websiteId}:${locationId}`);
}

/** Serializes writers on individual resources in deterministic ID order. */
export async function lockResources(
  { tx, scope }: WriteScope,
  resourceIds: readonly string[],
): Promise<void> {
  for (const id of unique(resourceIds).sort(compareIds)) {
    await advisoryLock(tx, `booking-resource:${scope.websiteId}:${id}`);
  }
}
