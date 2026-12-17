import type { ValidationAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { findSlots } from '../../domain/scheduling/slot-engine';
import { toAvailableSlotsView } from '../booking-view-mappers';
import { currentInstant } from '../services/clock-instant';
import { findBooking } from '../services/find-booking';
import { loadBookable } from '../services/load-bookable';
import { parseDateRange } from '../services/request-parsing';
import { loadScheduling } from '../services/scheduling-context';
import { whyNoSlots } from '../services/slot-emptiness';

import type { BookableService } from '../../domain/models/bookable-service';
import type { BookingId } from '../../domain/models/ids';
import type {
  BookingAccessError,
  BookingAccessScope,
} from '../../domain/ports/booking-access.port';
import type { BookingLocationFacts } from '../../domain/ports/booking-location.repository';
import type { BookingScope } from '../../domain/ports/booking.repository';
import type { BookingDependencies } from '../booking-dependencies';
import type { GetStaffSlotsInput } from '../contracts/booking-inputs';
import type { AvailableSlotsView } from '../contracts/booking-views';
import type { FindBookingError } from '../services/find-booking';
import type { BookableContextError } from '../services/load-bookable';
import type { SchedulingError } from '../services/scheduling-context';

export type GetStaffSlotsError =
  | BookingAccessError
  | FindBookingError
  | BookableContextError
  | ValidationAppError
  | SchedulingError;

interface SlotContext {
  readonly scope: BookingScope;
  readonly service: BookableService;
  readonly location: BookingLocationFacts;
  readonly ignoreBookingId?: BookingId;
}

export class GetStaffSlots {
  constructor(private readonly deps: BookingDependencies) {}

  execute(input: GetStaffSlotsInput): AppResultAsync<AvailableSlotsView, GetStaffSlotsError> {
    const now = currentInstant(this.deps.clock);

    return this.deps.access
      .authorizeWebsite('booking.manage', input.websiteId)
      .andThen((access) =>
        parseDateRange({ from: input.day, to: input.day }, 1).asyncAndThen((range) =>
          this.contextOf(access, input).map((context) => ({ ...context, range })),
        ),
      )
      .andThen(({ scope, service, location, ignoreBookingId, range }) =>
        loadScheduling(this.deps, {
          scope,
          service,
          location,
          range,
          now,
          startRules: 'staff',
          ...(ignoreBookingId === undefined ? {} : { ignoreBookingId }),
        }).map((scheduling) => {
          const slots = findSlots(scheduling);
          return toAvailableSlotsView(
            slots,
            location.zone,
            slots.length === 0 ? whyNoSlots(scheduling, service.requirements) : undefined,
          );
        }),
      );
  }

  private contextOf(
    access: BookingAccessScope,
    input: GetStaffSlotsInput,
  ): AppResultAsync<SlotContext, FindBookingError | BookableContextError> {
    if (input.bookingId !== undefined) {
      return findBooking(this.deps, access, input.bookingId).map(
        ({ scope, stored, service, location }) => ({
          scope,
          service,
          location,
          ignoreBookingId: stored.booking.id,
        }),
      );
    }
    return loadBookable(this.deps, access.scope, {
      serviceId: input.serviceId ?? '',
      locationId: input.locationId ?? '',
      channel: 'staff',
    }).map(({ service, location }) => ({ scope: access.scope, service, location }));
  }
}
