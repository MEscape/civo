import type { AuthorizationError } from '@modules/auth';

import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { combineAsync, okAsync, type AppResultAsync } from '@lib/result';

import { resolveEffectiveProfile, toWebsiteLegalOverviewView } from '../legal-view-mappers';

import type { WebsiteLegalOverviewView } from '../contracts/legal-views';
import type { LegalReadDependencies } from '../legal-dependencies';

export type GetWebsiteLegalOverviewError =
  AuthorizationError | ValidationAppError | InfrastructureAppError;

/** Reads stored legal configuration, active component obligations, and document context for one website. */
export class GetWebsiteLegalOverview {
  constructor(private readonly deps: LegalReadDependencies) {}

  execute(
    websiteId: string,
    websiteName?: string,
  ): AppResultAsync<WebsiteLegalOverviewView, GetWebsiteLegalOverviewError> {
    return this.deps.access.authorizeWebsite('website.read', websiteId).andThen((scope) =>
      combineAsync([
        this.deps.profiles.findByWebsiteId(scope.websiteId, scope.tenantId),
        this.deps.pageLegal.listPageCapabilities(scope.websiteId),
      ] as const).andThen(([stored, pages]) => {
        const resolvedName =
          websiteName ??
          (stored !== null && stored.organizationName.length > 0
            ? stored.organizationName
            : 'Website');
        const effective = resolveEffectiveProfile({
          stored,
          websiteId: scope.websiteId,
          tenantId: scope.tenantId,
          hints: { websiteName: resolvedName },
        });
        return okAsync(
          toWebsiteLegalOverviewView({
            websiteName: resolvedName,
            isPersisted: effective.isPersisted,
            profile: effective.profile,
            pages,
            settings: this.deps.settings,
          }),
        );
      }),
    );
  }
}
