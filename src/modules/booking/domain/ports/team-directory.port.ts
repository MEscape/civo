import type { ActorId } from '@modules/auth';

import type { ConflictAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { BookingAccessError } from './booking-access.port';
import type { WebsiteId } from '../models/ids';

export interface TeamMember {
  readonly id: ActorId;
  readonly name: string;
}

export interface TeamRoster {
  readonly members: readonly TeamMember[];
  readonly isTruncated: boolean;
}

export interface TeamDirectory {
  listEmployees(websiteId: WebsiteId): AppResultAsync<TeamRoster, BookingAccessError>;
  findEmployee(
    websiteId: WebsiteId,
    actorId: ActorId,
  ): AppResultAsync<TeamMember | null, BookingAccessError | ConflictAppError>;
}
