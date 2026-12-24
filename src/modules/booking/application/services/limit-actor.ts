import type { Actor } from '@modules/auth';

import type { InfrastructureAppError, RateLimitedAppError } from '@lib/errors';
import type { RateLimitPolicy, RateLimiter } from '@lib/rate-limit';
import type { AppResultAsync } from '@lib/result';

import { fromRateLimitFailure } from '../../domain/errors/booking-errors';

export type ActorLimitError = RateLimitedAppError | InfrastructureAppError;

/**
 * Spends one attempt of the authorized person's budget and passes their access on, or stops with the
 * module's own rate-limit error: `access.authorizeWebsite(…).andThen(withinActorLimit(deps, policy))`.
 * The subject is the actor the use case authorized, never anything from the request.
 */
export function withinActorLimit(
  deps: { readonly rateLimiter: RateLimiter },
  policy: RateLimitPolicy,
) {
  return <TAccess extends { readonly actor: Actor }>(
    access: TAccess,
  ): AppResultAsync<TAccess, ActorLimitError> =>
    deps.rateLimiter
      .enforce({
        policy,
        subject: { kind: 'actor', tenantId: access.actor.tenantId, actorId: access.actor.id },
      })
      .map(() => access)
      .mapErr(fromRateLimitFailure);
}
