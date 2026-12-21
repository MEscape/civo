import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { loadClampedPage } from '@lib/pagination';
import type { PageRequest } from '@lib/pagination';
import { okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { unique } from '@lib/utils';

import { PLATFORM_TENANT_ID } from '../../domain/models/tenant';
import { MAX_WEBSITE_OPTIONS } from '../auth-limits';
import { loadAuthorizedInvitationScope } from '../services/load-authorized-invitation-scope';

import type { UserAdministrationDependencies } from '../auth-dependencies';
import type { AuthorizationError } from '../authorization-service';
import type {
  InvitationListScope,
  InvitationListing,
  InvitationView,
} from '../contracts/user-views';

/** The invitations of the authorized scope that can still be accepted, newest first. */
export class ListInvitations {
  constructor(private readonly deps: UserAdministrationDependencies) {}

  execute(
    page: PageRequest,
    scope?: InvitationListScope,
  ): AppResultAsync<
    InvitationListing,
    AuthorizationError | InfrastructureAppError | ValidationAppError
  > {
    const { invitations, tenants, clock } = this.deps;

    return loadAuthorizedInvitationScope(this.deps, scope)
      .andThen(({ tenantIds, isTruncated }) =>
        loadClampedPage(page, (selectedPage) =>
          invitations.listOpenForTenants(tenantIds, clock.now(), selectedPage),
        ).map((found) => ({ found, isTruncated })),
      )
      .andThen(({ found, isTruncated }) => {
        const websiteIds = unique(found.items.map(({ tenantId }) => tenantId)).filter(
          (id) => id !== PLATFORM_TENANT_ID,
        );
        const namesLookup =
          websiteIds.length === 0
            ? okAsync({ websites: [], isTruncated: false })
            : tenants.listNames(websiteIds, MAX_WEBSITE_OPTIONS);
        return namesLookup.map(({ websites }) => {
          const websiteNames = new Map(websites.map((website) => [website.id, website.name]));
          return {
            ...found,
            isTruncated,
            items: found.items.map((invitation): InvitationView => ({
              id: invitation.id,
              tenantId: invitation.tenantId,
              websiteName: websiteNames.get(invitation.tenantId) ?? null,
              email: invitation.email,
              role: invitation.role,
              expiresAt: invitation.expiresAt,
              createdAt: invitation.createdAt,
            })),
          };
        });
      });
  }
}
