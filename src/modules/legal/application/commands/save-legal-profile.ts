import type { AuthorizationError } from '@modules/auth';

import type { InfrastructureAppError, RateLimitedAppError, ValidationAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import { fromRateLimitFailure } from '../../domain/errors/legal-errors';
import { validateLegalProfileDraft } from '../../domain/models/legal-profile';
import { toLegalProfileView } from '../legal-view-mappers';
import { LEGAL_RATE_LIMITS } from '../rate-limits';

import type { SaveLegalProfileInput } from '../contracts/legal-inputs';
import type { LegalProfileView } from '../contracts/legal-views';
import type { LegalWriteDependencies } from '../legal-dependencies';

export type SaveLegalProfileError =
  AuthorizationError | ValidationAppError | RateLimitedAppError | InfrastructureAppError;

/** Persists website-scoped legal controller, DPO, accessibility, and tracking settings. */
export class SaveLegalProfile {
  constructor(private readonly deps: LegalWriteDependencies) {}

  execute(input: SaveLegalProfileInput): AppResultAsync<LegalProfileView, SaveLegalProfileError> {
    return this.deps.access
      .authorizeWebsite('website.update', input.websiteId)
      .andThen((scope) =>
        this.deps.rateLimiter
          .enforce({
            policy: LEGAL_RATE_LIMITS.saveProfile,
            subject: {
              kind: 'actor',
              tenantId: scope.tenantId,
              actorId: scope.actorId,
            },
          })
          .map(() => scope)
          .mapErr(fromRateLimitFailure),
      )
      .andThen((scope) =>
        validateLegalProfileDraft(input)
          .asyncAndThen((draft) =>
            this.deps.profiles.upsert(scope.websiteId, scope.tenantId, draft),
          )
          .map((saved) => {
            this.deps.audit.record({
              type: 'legal.profile_updated',
              actorId: scope.actorId,
              websiteId: saved.websiteId,
              tenantId: saved.tenantId,
              country: saved.country,
              bundesland: saved.bundesland,
              entityKind: saved.entityKind,
            });
            return toLegalProfileView(saved);
          }),
      );
  }
}
