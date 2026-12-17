import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { ok } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { parseActorMessageId } from '../../domain/models/ids';
import { BOOKING_RATE_LIMITS } from '../rate-limits';
import { currentInstant } from '../services/clock-instant';
import { withinActorLimit } from '../services/limit-actor';

import type { BookingAccessError } from '../../domain/ports/booking-access.port';
import type { EmployeeAreaDependencies } from '../booking-dependencies';
import type { MarkMessagesReadInput } from '../contracts/employee-inputs';
import type { MarkedReadView } from '../contracts/employee-views';
import type { ActorLimitError } from '../services/limit-actor';

export type MarkMessagesReadError =
  BookingAccessError | ActorLimitError | ValidationAppError | InfrastructureAppError;

/** @audit-exempt reading one's own inbox changes nothing anyone else sees or relies on. */
export class MarkMessagesRead {
  constructor(private readonly deps: EmployeeAreaDependencies) {}

  execute(input: MarkMessagesReadInput): AppResultAsync<MarkedReadView, MarkMessagesReadError> {
    const now = currentInstant(this.deps.clock);
    const parsedMessageId =
      input.messageId === null ? ok(null) : parseActorMessageId(input.messageId);

    return this.deps.access
      .authorizeWebsite('booking.read.own', input.websiteId)
      .andThen((access) =>
        parsedMessageId.asyncAndThen((messageId) =>
          withinActorLimit(this.deps, BOOKING_RATE_LIMITS.employeeActor, access.actor).andThen(() =>
            this.deps.messages
              .markRead(access.scope, access.actor.id, { messageId, now })
              .map((marked) => ({ websiteId: access.scope.websiteId, marked })),
          ),
        ),
      );
  }
}
