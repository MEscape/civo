import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';
import { unique } from '@lib/utils';

import { SERVICE_LIMITS } from '../contracts/booking-constraints';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { ServiceAdminDependencies } from '../booking-dependencies';
import type { WebsiteTargetInput } from '../contracts/booking-inputs';
import type { BookingChoicesView } from '../contracts/service-views';

export type GetBookingChoicesError = BookingAccessError | InfrastructureAppError;

export class GetBookingChoices {
  constructor(private readonly deps: ServiceAdminDependencies) {}

  execute(input: WebsiteTargetInput): AppResultAsync<BookingChoicesView, GetBookingChoicesError> {
    const { access, services } = this.deps;

    return access.authorizeWebsite('page.update', input.websiteId).andThen(({ scope }) =>
      services.listNames(scope, SERVICE_LIMITS.listMax).map(({ services: all, isTruncated }) => {
        const running = all.filter((service) => service.isActive);
        return {
          isTruncated,
          services: running.map(({ id, name, category }) => ({ id, name, category })),
          categories: unique(
            running.flatMap(({ category }) => (category === null ? [] : [category])),
          ).sort((a, b) => a.localeCompare(b)),
        };
      }),
    );
  }
}
