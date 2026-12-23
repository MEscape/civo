import type { InfrastructureAppError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { createProfileDraft } from '../../domain/models/profile';
import { AUTH_RATE_LIMITS } from '../rate-limits';
import { enforceSubjectLimit } from '../services/enforce-rate-limit';
import { loadAuthorizedOwnActor } from '../services/load-authorized-own-actor';

import type { ActorId } from '../../domain/models/ids';
import type { ProfileDraft } from '../../domain/models/profile';
import type { AuthenticatorError } from '../../domain/ports/authenticator.port';
import type { AuthorizationError } from '../authorization-service';
import type { ProfileDependencies } from '../profile-dependencies';
import type { RateLimitError } from '../services/enforce-rate-limit';

type UpdateOwnProfileError = AuthorizationError | AuthenticatorError | RateLimitError;

/**
 * Updates only the authenticated account. Neither roles nor email can be changed through this input.
 * Validates the draft before reading the account and enforces the per-account write budget before
 * uploading images or mutating the provider record.
 */
export class UpdateOwnProfile {
  constructor(private readonly deps: ProfileDependencies) {}

  execute(input: ProfileDraft): AppResultAsync<void, UpdateOwnProfileError> {
    return loadAuthorizedOwnActor(this.deps).andThen((actor) =>
      createProfileDraft(input)
        .asyncAndThen((draft) =>
          this.deps.account.read(actor.id).map((profile) => ({ draft, profile })),
        )
        .andThen(({ draft, profile }) =>
          enforceSubjectLimit(this.deps, {
            policy: AUTH_RATE_LIMITS.updateProfile,
            subject: { kind: 'actor', tenantId: 'account', actorId: actor.id },
          }).andThen(() => this.save(actor.id, profile.image, draft)),
        ),
    );
  }

  private save(
    actorId: ActorId,
    previousImage: string | null,
    draft: ProfileDraft,
  ): AppResultAsync<void, AuthenticatorError> {
    const uploaded: AppResultAsync<string | null | undefined, InfrastructureAppError> = draft.image
      ? this.deps.images.upload(actorId, draft.image)
      : okAsync(draft.image);

    return uploaded.andThen((image) =>
      this.deps.account
        .update(actorId, {
          name: draft.name,
          ...(image === undefined ? {} : { image }),
        })
        .orElse((error) =>
          typeof image === 'string'
            ? this.deps.images
                .remove(actorId, image)
                .orElse(() => okAsync(undefined))
                .andThen(() => errAsync(error))
            : errAsync(error),
        )
        .andThen(() => {
          this.deps.audit.record({ type: 'authentication.profile_updated', actorId });
          // Once the provider committed, cleanup failure must not report a failed save.
          return image !== undefined && previousImage !== null
            ? this.deps.images.remove(actorId, previousImage).orElse(() => okAsync(undefined))
            : okAsync(undefined);
        }),
    );
  }
}
