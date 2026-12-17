import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { WebsiteTargetInput } from '../contracts/booking-inputs';

export type CountUnreadMessagesError = BookingAccessError | InfrastructureAppError;

export class CountUnreadMessages {
  constructor(private readonly deps: EmployeeAreaDependencies) {}

  execute(input: WebsiteTargetInput): AppResultAsync<number, CountUnreadMessagesError> {
    return this.deps.access
      .authorizeWebsite('booking.read.own', input.websiteId)
      .andThen(({ actor, scope }) => this.deps.messages.countUnread(scope, actor.id));
  }
}
