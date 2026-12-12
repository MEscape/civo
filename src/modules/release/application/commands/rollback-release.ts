import type { ConflictAppError, NotFoundAppError, UnexpectedAppError } from '@lib/errors';
import { err, errAsync, ok, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { releaseNotFound, releaseSnapshotCorrupted } from '../../domain/errors/release-errors';
import { parseReleaseId } from '../../domain/models/ids';
import { ensureActivatable } from '../../domain/models/release';
import { RELEASE_RATE_LIMITS } from '../rate-limits';
import { toReleaseSummaryView } from '../release-view-mappers';
import { withinActorLimit } from '../services/within-actor-limit';

import type { Release } from '../../domain/models/release';
import type { RollbackReleaseInput } from '../contracts/release-inputs';
import type { ReleaseSummaryView } from '../contracts/release-views';
import type { ReleaseOperationError, RollbackReleaseDependencies } from '../release-dependencies';
import type { ActorLimitError } from '../services/within-actor-limit';

export type RollbackReleaseError =
  ReleaseOperationError | ConflictAppError | UnexpectedAppError | ActorLimitError;

/**
 * Makes a previously published release live again. Only the pointer moves:
 * the release is never rebuilt or edited, so what goes live is byte for
 * byte what was live before.
 *
 * Loading the target reads and validates its snapshot, which doubles as
 * the integrity check: a corrupted release is refused instead of served.
 */
export class RollbackRelease {
  constructor(private readonly deps: RollbackReleaseDependencies) {}

  execute(input: RollbackReleaseInput): AppResultAsync<ReleaseSummaryView, RollbackReleaseError> {
    const { releases, audit, legal } = this.deps;

    return this.deps.access
      .authorizeWebsite('release.rollback', input.websiteId)
      .andThen(withinActorLimit(this.deps, RELEASE_RATE_LIMITS.rollback))
      .andThen(({ actor, websiteId }) =>
        parseReleaseId(input.releaseId)
          .asyncAndThen((releaseId) => releases.findById(websiteId, releaseId))
          .andThen((release): AppResultAsync<Release, NotFoundAppError> =>
            release === null ? errAsync(releaseNotFound()) : okAsync(release),
          )
          .andThen((release) =>
            ensureActivatable(release)
              .andThen((activatable) =>
                !legal.isValidStored(activatable.snapshot.legal)
                  ? err(
                      releaseSnapshotCorrupted(
                        new Error('Stored release legal snapshot is invalid.'),
                      ),
                    )
                  : ok(activatable),
              )
              .asyncAndThen(() => releases.activate({ websiteId, releaseId: release.id })),
          )
          .map((activation) => {
            audit.record({
              type: 'release.rolled_back',
              actorId: actor.id,
              tenantId: actor.tenantId,
              websiteId,
              releaseId: activation.release.id,
              releaseNumber: activation.release.releaseNumber,
              previousReleaseId: activation.previousReleaseId,
            });
            return toReleaseSummaryView(activation.release, activation.release.id);
          }),
      );
  }
}
