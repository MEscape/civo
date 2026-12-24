import type { InfrastructureAppError, NotFoundAppError, ValidationAppError } from '@lib/errors';
import { clampToLastPage, offsetOf, pageCountOf, resolvePageRequest } from '@lib/pagination';
import { ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { parseBookingLocationId } from '../../domain/models/ids';
import { ADOPTABLE_PAGE_LIMITS } from '../booking-limits';
import { SERVICE_LIMITS } from '../contracts/booking-constraints';
import { toAdoptableView } from '../services/adoptable-view';
import { loadLocation } from '../services/load-service-at-location';
import { loadLocationNames, nameView } from '../services/service-names';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { ListAdoptableServicesInput } from '../contracts/service-inputs';
import type { AdoptablePageView } from '../contracts/service-views';

export type ListAdoptableServicesError =
  BookingAccessError | ValidationAppError | NotFoundAppError | InfrastructureAppError;

export class ListAdoptableServices {
  constructor(private readonly deps: ServiceAdminDependencies) {}

  execute(
    input: ListAdoptableServicesInput,
  ): AppResultAsync<AdoptablePageView, ListAdoptableServicesError> {
    const { access, services } = this.deps;
    const rawSource = input.sourceLocationId;
    const parsedSource =
      rawSource === undefined || rawSource === ''
        ? ok(undefined)
        : parseBookingLocationId(rawSource);

    return access.authorizeWebsite('booking.configure', input.websiteId).andThen(({ scope }) =>
      parsedSource.asyncAndThen((sourceId) =>
        loadLocation(this.deps, scope, input.locationId).andThen((location) =>
          services.listAdoptable(scope, location.id, SERVICE_LIMITS.listMax).andThen((found) =>
            loadLocationNames(
              this.deps,
              scope,
              found.services.flatMap(({ offeredAt }) => offeredAt),
            ).map((names): AdoptablePageView => {
              const search = input.search?.trim().toLowerCase() ?? '';
              const matching = found.services
                .filter(
                  (service) =>
                    (search === '' || service.name.toLowerCase().includes(search)) &&
                    (sourceId === undefined || service.offeredAt.includes(sourceId)),
                )
                .map((service) => toAdoptableView(service, names))
                .sort((a, b) => a.name.localeCompare(b.name));
              const paging = clampToLastPage(
                resolvePageRequest(input.page, ADOPTABLE_PAGE_LIMITS),
                matching.length,
              );
              const start = offsetOf(paging);
              const sourceIds = new Set(found.services.flatMap((service) => service.offeredAt));
              return {
                location: { id: location.id, name: location.name },
                items: matching.slice(start, start + paging.pageSize),
                page: paging.page,
                pageSize: paging.pageSize,
                total: matching.length,
                pageCount: pageCountOf(matching.length, paging.pageSize),
                sources: [...sourceIds].flatMap((id) => nameView(id, names) ?? []),
                isTruncated: found.isTruncated,
              };
            }),
          ),
        ),
      ),
    );
  }
}
