import { randomUUID } from 'node:crypto';

import { db, retryTransient, rollbackWith, rollbackable, toJsonValue } from '@lib/db';
import type { ConflictAppError, InfrastructureAppError, NotFoundAppError } from '@lib/errors';

import { serviceNotFound, serviceStale } from '../../domain/errors/booking-errors';
import { toBookableServiceId } from '../../domain/models/ids';
import { asInstant, laterOf } from '../../domain/time/instant';
import { toRecordInstant, versionWindow } from '../prisma/instant-record-mapper';
import { toServiceColumns } from '../prisma/service-admin-record-mapper';
import { serviceLocationsOf, servicesOf } from '../prisma/tenant-ownership';

import { writeBookingChange } from './booking-change-write';
import { readService } from './service-lookup-queries';

import type { BookableServiceId, BookingLocationId } from '../../domain/models/ids';
import type { ServiceLocationSetting } from '../../domain/models/service-location';
import type { NewService, StoredService } from '../../domain/models/stored-service';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { ServiceChange } from '../../domain/ports/service-admin.repository';
import type { Instant } from '../../domain/time/instant';
import type { WriteScope } from '../prisma/tenant-ownership';

const linksOf = (setting: Pick<ServiceLocationSetting, 'resources'>) =>
  toJsonValue(setting.resources.map(({ resourceId, isRequired }) => ({ resourceId, isRequired })));

export async function writeNewService(
  scope: BookingScope,
  created: {
    readonly service: NewService;
    readonly locationId: BookingLocationId;
    readonly setting: Omit<ServiceLocationSetting, 'locationId'>;
  },
  now: Instant,
): Promise<StoredService> {
  const id = randomUUID();
  const stamp = toRecordInstant(now);
  const { service, locationId, setting } = created;
  await retryTransient(() =>
    db.transaction(async (tx) => {
      await tx.orm.public.BookableService.select('id').create({
        id,
        tenantId: scope.tenantId,
        websiteId: scope.websiteId,
        ...toServiceColumns(service),
        createdAt: stamp,
        updatedAt: stamp,
      });
      await tx.orm.public.BookableServiceLocation.select('serviceId').create({
        serviceId: id,
        locationId,
        tenantId: scope.tenantId,
        websiteId: scope.websiteId,
        isActive: setting.isActive,
        isOnlineBookable: setting.isOnlineBookable,
        resources: linksOf(setting),
        createdAt: stamp,
        updatedAt: stamp,
      });
    }),
  );
  return {
    ...service,
    id: toBookableServiceId(id),
    locations: [{ locationId, ...setting, updatedAt: now }],
    updatedAt: now,
  };
}

type WriteRefusal = ConflictAppError | NotFoundAppError | InfrastructureAppError;

export async function writeEnablement(request: {
  readonly scope: BookingScope;
  readonly serviceId: BookableServiceId;
  readonly setting: ServiceLocationSetting;
  readonly now: Instant;
}) {
  const { scope, serviceId, setting, now } = request;
  const stamp = toRecordInstant(now);
  return rollbackable<StoredService, WriteRefusal>(() =>
    retryTransient(() =>
      db.transaction(async (tx) => {
        await tx.orm.public.BookableServiceLocation.select('serviceId').create({
          serviceId,
          locationId: setting.locationId,
          tenantId: scope.tenantId,
          websiteId: scope.websiteId,
          isActive: setting.isActive,
          isOnlineBookable: setting.isOnlineBookable,
          resources: linksOf(setting),
          createdAt: stamp,
          updatedAt: stamp,
        });
        const saved = await readService(scope, serviceId, tx);
        if (saved === null) {
          return rollbackWith(serviceNotFound());
        }
        return saved.isOk() ? saved.value : rollbackWith(saved.error);
      }),
    ),
  );
}

async function swapService(
  write: WriteScope,
  change: NonNullable<ServiceChange['service']>,
): Promise<boolean> {
  const { tx, scope, now } = write;
  const stamp = laterOf(now, asInstant(change.expected + 1));
  const swapped = await servicesOf(scope, tx)
    .where({ id: change.stored.id })
    .where((service) => service.updatedAt.gte(versionWindow(change.expected).from))
    .where((service) => service.updatedAt.lt(versionWindow(change.expected).until))
    .updateAndCount({ ...toServiceColumns(change.stored), updatedAt: toRecordInstant(stamp) });
  return swapped > 0;
}

async function swapSetting(
  write: WriteScope,
  change: NonNullable<ServiceChange['setting']>,
): Promise<boolean> {
  const { tx, scope, now } = write;
  const stamp = laterOf(now, asInstant(change.expected + 1));
  const swapped = await serviceLocationsOf(scope, tx)
    .where({
      serviceId: change.serviceId,
      locationId: change.stored.locationId,
    })
    .where((setting) => setting.updatedAt.gte(versionWindow(change.expected).from))
    .where((setting) => setting.updatedAt.lt(versionWindow(change.expected).until))
    .updateAndCount({
      isActive: change.stored.isActive,
      isOnlineBookable: change.stored.isOnlineBookable,
      resources: linksOf(change.stored),
      updatedAt: toRecordInstant(stamp),
    });
  return swapped > 0;
}

export async function writeServiceChange(scope: BookingScope, change: ServiceChange) {
  const { service, setting, cancellations, now } = change;
  const id = service?.stored.id ?? setting?.serviceId;
  return rollbackable<StoredService, WriteRefusal>(() =>
    retryTransient(() =>
      db.transaction(async (tx) => {
        if (id === undefined) {
          return rollbackWith(serviceNotFound());
        }
        if (service !== null && !(await swapService({ tx, scope, now }, service))) {
          return rollbackWith(serviceStale());
        }
        if (setting !== null && !(await swapSetting({ tx, scope, now }, setting))) {
          return rollbackWith(serviceStale());
        }
        for (const cancellation of cancellations) {
          const written = await writeBookingChange({ tx, scope, now }, cancellation);
          if (written.kind === 'refused') {
            return rollbackWith(written.error);
          }
        }
        const saved = await readService(scope, id, tx);
        if (saved === null) {
          return rollbackWith(serviceNotFound());
        }
        return saved.isOk() ? saved.value : rollbackWith(saved.error);
      }),
    ),
  );
}
