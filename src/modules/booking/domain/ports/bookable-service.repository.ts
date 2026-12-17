import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { BookingScope } from './booking.repository';
import type { BookableService } from '../models/bookable-service';
import type { BookableServiceId } from '../models/ids';

export interface BookableServiceRepository {
  findById(
    scope: BookingScope,
    id: BookableServiceId,
  ): AppResultAsync<BookableService | null, InfrastructureAppError>;

  findByIds(
    scope: BookingScope,
    ids: readonly BookableServiceId[],
  ): AppResultAsync<ReadonlyMap<BookableServiceId, BookableService>, InfrastructureAppError>;
}
