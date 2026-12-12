import type { ActorId, AuthorizationError, Permission, TenantId } from '@modules/auth';

import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { WebsiteId } from '../models/ids';

export interface AuthorizedLegalScope {
  readonly websiteId: WebsiteId;
  readonly actorId: ActorId;
  readonly tenantId: TenantId;
}

export interface LegalAccess {
  authorizeWebsite(
    permission: Extract<Permission, 'website.read' | 'website.update'>,
    rawWebsiteId: unknown,
  ): AppResultAsync<
    AuthorizedLegalScope,
    AuthorizationError | ValidationAppError | InfrastructureAppError
  >;
}
