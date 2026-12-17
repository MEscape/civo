import type { AuthorizationService, getAuthQueries, Permission } from '@modules/auth';

import type { InfrastructureAppError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import {
  BOOKING_VALIDATION_CODES,
  fieldValidationFailed,
} from '../../domain/errors/booking-errors';
import { parseWebsiteId } from '../../domain/models/ids';

import type { WebsiteId } from '../../domain/models/ids';
import type {
  BookingAccess,
  BookingAccessError,
  BookingAccessScope,
} from '../../domain/ports/booking-access.port';

export class AuthBookingAccess implements BookingAccess {
  constructor(
    private readonly getQueries: () => Pick<
      ReturnType<typeof getAuthQueries>,
      'authorizeWebsiteAccess'
    >,
    private readonly authorization: Pick<AuthorizationService, 'requireActor'>,
  ) {}

  authorizeWebsite(
    permission: Permission,
    rawWebsiteId: unknown,
  ): AppResultAsync<BookingAccessScope, BookingAccessError> {
    return this.authorization.requireActor().andThen((actor) => {
      if (typeof rawWebsiteId !== 'string') {
        return errAsync(fieldValidationFailed('websiteId', BOOKING_VALIDATION_CODES.idInvalid));
      }
      return parseWebsiteId(rawWebsiteId).asyncAndThen((websiteId) =>
        this.getQueries()
          .authorizeWebsiteAccess.execute(permission, websiteId)
          .map((tenantId) => ({
            websiteId,
            actor: { ...actor, tenantId },
            scope: { tenantId, websiteId },
          })),
      );
    });
  }

  checkWebsitePermission(
    permission: Permission,
    websiteId: WebsiteId,
  ): AppResultAsync<boolean, InfrastructureAppError> {
    return this.getQueries()
      .authorizeWebsiteAccess.execute(permission, websiteId)
      .map(() => true)
      .orElse((error) => (error.kind === 'infrastructure' ? errAsync(error) : okAsync(false)));
  }
}
