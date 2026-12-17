import type { ActorId } from '@modules/auth';

import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { BookingScope } from './booking.repository';
import type { ActorMessage } from '../models/actor-message';
import type { ActorMessageId } from '../models/ids';
import type { Instant } from '../time/instant';

export interface ActorMessagePage {
  readonly items: readonly ActorMessage[];
  readonly total: number;
  readonly unread: number;
}

export interface ActorMessageRepository {
  list(
    scope: BookingScope,
    actorId: ActorId,
    page: { readonly limit: number; readonly offset: number },
  ): AppResultAsync<ActorMessagePage, InfrastructureAppError>;

  countUnread(
    scope: BookingScope,
    actorId: ActorId,
  ): AppResultAsync<number, InfrastructureAppError>;

  markRead(
    scope: BookingScope,
    actorId: ActorId,
    change: { readonly messageId: ActorMessageId | null; readonly now: Instant },
  ): AppResultAsync<number, InfrastructureAppError>;
}
