import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { parseWebsiteId } from '../../domain/models/ids';
import {
  buildDefaultLegalProfile,
  DEFAULT_LEGAL_PROFILE_ID,
  validateLegalProfileDraft,
} from '../../domain/models/legal-profile';
import { toLegalProfileView } from '../legal-view-mappers';

import type { ProvisionInitialLegalProfileInput } from '../contracts/legal-inputs';
import type { LegalProfileView } from '../contracts/legal-views';
import type { LegalProvisionDependencies } from '../legal-dependencies';

export type ProvisionInitialLegalProfileError = ValidationAppError | InfrastructureAppError;

/**
 * Seeds the initial legal profile for a newly created website. Deliberately has no actor and
 * no authorization: it is exported only through `@modules/legal` for module-to-module use, and
 * `tenantId` MUST come from a stored record, never a request.
 *
 * @authorization system Called by the website module right after it created and authorized the website; never reachable from a request.
 */
export class ProvisionInitialLegalProfile {
  constructor(private readonly deps: LegalProvisionDependencies) {}

  execute(
    input: ProvisionInitialLegalProfileInput,
  ): AppResultAsync<LegalProfileView, ProvisionInitialLegalProfileError> {
    const { tenantId } = input;

    return parseWebsiteId(input.websiteId).asyncAndThen((websiteId) => {
      const initial = buildDefaultLegalProfile({
        websiteId,
        tenantId,
        hints: {
          websiteName: input.organizationName,
          country: input.country,
          bundesland: input.bundesland,
          entityKind: input.entityKind,
        },
        fallbackId: DEFAULT_LEGAL_PROFILE_ID,
        updatedAt: new Date(0),
      });

      return validateLegalProfileDraft(initial)
        .asyncAndThen((draft) => this.deps.profiles.upsert(websiteId, tenantId, draft))
        .map((saved) => {
          this.deps.audit.record({
            type: 'legal.profile_provisioned',
            websiteId: saved.websiteId,
            tenantId: saved.tenantId,
            country: saved.country,
            bundesland: saved.bundesland,
            entityKind: saved.entityKind,
          });
          return toLegalProfileView(saved);
        });
    });
  }
}
