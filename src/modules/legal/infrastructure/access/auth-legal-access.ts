import type {
  AuthorizationError,
  AuthorizationService,
  getAuthQueries,
  Permission,
} from '@modules/auth';

import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { errAsync, type AppResultAsync } from '@lib/result';

import { LEGAL_VALIDATION_CODES, legalInvalidInput } from '../../domain/errors/legal-errors';
import { parseWebsiteId } from '../../domain/models/ids';

import type { AuthorizedLegalScope, LegalAccess } from '../../domain/ports/legal-access.port';

/** Delegates website-level legal permission checks to `@modules/auth` without caching actors. */
export class AuthLegalAccess implements LegalAccess {
  constructor(
    private readonly getQueries: () => Pick<
      ReturnType<typeof getAuthQueries>,
      'authorizeWebsiteAccess'
    >,
    private readonly authorization: Pick<AuthorizationService, 'requireActor'>,
  ) {}

  authorizeWebsite(
    permission: Extract<Permission, 'website.read' | 'website.update'>,
    rawWebsiteId: unknown,
  ): AppResultAsync<
    AuthorizedLegalScope,
    AuthorizationError | ValidationAppError | InfrastructureAppError
  > {
    return this.authorization.requireActor().andThen(() => {
      if (typeof rawWebsiteId !== 'string') {
        return errAsync(
          legalInvalidInput({ websiteId: [LEGAL_VALIDATION_CODES.websiteIdInvalid] }),
        );
      }
      return parseWebsiteId(rawWebsiteId).asyncAndThen((websiteId) =>
        this.getQueries()
          .authorizeWebsiteAccess.execute(permission, websiteId)
          .map(({ actor, tenantId }) => ({ websiteId, tenantId, actorId: actor.id })),
      );
    });
  }
}
