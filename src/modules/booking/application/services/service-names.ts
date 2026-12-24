import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';
import { isDefined, unique } from '@lib/utils';

import type { BookingLocationId } from '../../domain/models/ids';
import type { ServiceOrigin } from '../../domain/models/service-origin';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { LocationNameView, ServiceOriginView } from '../contracts/service-views';

export type LocationNames = ReadonlyMap<BookingLocationId, string>;

/** The names of the given locations; where a service knows of none, `null` is left out. */
export function loadLocationNames(
  deps: Pick<ServiceAdminDependencies, 'locations'>,
  scope: BookingScope,
  ids: ReadonlyArray<BookingLocationId | null>,
): AppResultAsync<LocationNames, InfrastructureAppError> {
  return deps.locations
    .findByIds(scope, unique(ids.filter(isDefined)))
    .map((found) => new Map([...found].map(([id, { name }]) => [id, name])));
}

export function nameView(id: BookingLocationId, names: LocationNames): LocationNameView | null {
  const name = names.get(id);
  return name === undefined ? null : { id, name };
}

export function toOriginView(origin: ServiceOrigin, names: LocationNames): ServiceOriginView {
  switch (origin.kind) {
    case 'own':
      return { kind: 'own' };
    case 'copy':
      return { kind: 'copy', from: nameView(origin.fromLocationId, names) };
    case 'linked':
      return { kind: 'linked', from: nameView(origin.homeLocationId, names) };
  }
}
