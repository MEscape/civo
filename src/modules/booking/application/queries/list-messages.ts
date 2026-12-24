import type { InfrastructureAppError } from '@lib/errors';
import { offsetOf, resolvePageRequest, toPage } from '@lib/pagination';
import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { unique } from '@lib/utils';

import { CALENDAR_CHANGED } from '../../domain/models/actor-message';
import { formatInstantInZone } from '../../domain/time/instant-format';
import { addLocalDays, formatLocalDate } from '../../domain/time/local-date';
import { localDateOf } from '../../domain/time/time-zone';
import { MESSAGE_PAGE_LIMITS } from '../booking-limits';
import { currentInstant } from '../services/clock-instant';
import { loadPlaces } from '../services/employee-labels';

import type { ActorMessage } from '../../domain/models/actor-message';
import type { BookableServiceId } from '../../domain/models/ids';
import type { StoredService } from '../../domain/models/stored-service';
import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { Instant } from '../../domain/time/instant';
import type { TimeZone } from '../../domain/time/time-zone';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { ListMessagesInput } from '../contracts/employee-inputs';
import type { MessagePageView, MessageView } from '../contracts/employee-views';
import type { LocationsById } from '../services/employee-labels';

export type ListMessagesError = BookingAccessError | InfrastructureAppError;

export class ListMessages {
  constructor(private readonly deps: EmployeeAreaDependencies) {}

  execute(input: ListMessagesInput): AppResultAsync<MessagePageView, ListMessagesError> {
    const { access, messages, resources, serviceAdmin } = this.deps;
    const now = currentInstant(this.deps.clock);
    const request = resolvePageRequest({ page: input.page }, MESSAGE_PAGE_LIMITS);

    return access
      .authorizeWebsite('booking.read.own', input.websiteId)
      .andThen(({ actor, scope }) =>
        ResultAsync.combine([
          messages.list(scope, actor.id, { limit: request.pageSize, offset: offsetOf(request) }),
          resources.findEmployeeOf(scope, actor.id),
        ] as const).andThen(([found, own]) => {
          const serviceIds = unique(
            found.items.flatMap((message) => ('serviceId' in message ? [message.serviceId] : [])),
          );
          return ResultAsync.combine([
            serviceAdmin.findByIds(scope, serviceIds),
            loadPlaces(this.deps, scope, {
              own,
              others: found.items.map(({ locationId }) => locationId),
            }),
          ] as const).map(([services, { locations, zone }]): MessagePageView => {
            const today = zone === null ? null : localDateOf(now, zone);
            const items = found.items.flatMap((message) =>
              toMessageView(message, { locations, services, zone }),
            );
            return {
              ...toPage(items, found.total, request),
              unread: found.unread,
              today: today === null ? '' : formatLocalDate(today),
              yesterday: today === null ? '' : formatLocalDate(addLocalDays(today, -1)),
            };
          });
        }),
      );
  }
}

function toMessageView(
  message: ActorMessage,
  names: {
    readonly locations: LocationsById;
    readonly services: ReadonlyMap<BookableServiceId, StoredService>;
    readonly zone: TimeZone | null;
  },
): MessageView[] {
  const location = names.locations.get(message.locationId);
  const zone = location?.zone ?? names.zone;
  if (zone === null) {
    return [];
  }
  const at = (instant: Instant) => formatInstantInZone(instant, zone);
  const base = {
    id: message.id,
    locationName: location?.name ?? null,
    timeZone: zone,
    createdAt: at(message.createdAt),
    day: formatLocalDate(localDateOf(message.createdAt, zone)),
    isRead: message.readAt !== null,
  };
  return [
    message.type === CALENDAR_CHANGED
      ? { ...base, type: message.type, parts: message.parts }
      : {
          ...base,
          type: message.type,
          bookingId: message.bookingId,
          serviceName: names.services.get(message.serviceId)?.name ?? null,
          start: at(message.start),
        },
  ];
}
