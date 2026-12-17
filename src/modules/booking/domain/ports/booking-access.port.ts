import type { Actor, AuthorizationError, Permission } from '@modules/auth';

import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { BookingScope } from './booking.repository';
import type { WebsiteId } from '../models/ids';

export type BookingAccessError = AuthorizationError | ValidationAppError | InfrastructureAppError;

export interface BookingAccessScope {
  readonly actor: Actor;
  readonly websiteId: WebsiteId;
  readonly scope: BookingScope;
}

export interface BookingAccess {
  authorizeWebsite(
    permission: Permission,
    rawWebsiteId: unknown,
  ): AppResultAsync<BookingAccessScope, BookingAccessError>;

  /**
   * Checks a secondary permission for the already-authenticated actor on an already-validated website.
   * Returns `ok(false)` strictly on forbidden/unauthorized; propagates infrastructure failures.
   */
  checkWebsitePermission(
    permission: Permission,
    websiteId: WebsiteId,
  ): AppResultAsync<boolean, InfrastructureAppError>;
}
