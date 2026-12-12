import type { InfrastructureAppError, ValidationAppError } from '@lib/errors';
import { okAsync, type AppResultAsync } from '@lib/result';

import { parseWebsiteId } from '../../domain/models/ids';
import { resolveEffectiveProfile } from '../legal-view-mappers';
import { toSnapshotLegalWithEvaluation } from '../services/snapshot-legal-mapper';

import type { BuildLegalReleaseSnapshotInput } from '../contracts/legal-inputs';
import type { SnapshotLegal } from '../contracts/legal-snapshot';
import type { LegalSnapshotDependencies } from '../legal-dependencies';

export type BuildLegalReleaseSnapshotError = ValidationAppError | InfrastructureAppError;

export interface LegalReleaseSnapshotResult {
  readonly snapshot: SnapshotLegal;
  readonly isPublishReady: boolean;
  readonly blockingCount: number;
}

/**
 * Produces the frozen legal snapshot embedded inside a published `WebsiteRelease`.
 *
 * @authorization system Called by the release module during release publication and verified seed workflows after the caller authorizes website access.
 */
export class BuildLegalReleaseSnapshot {
  constructor(private readonly deps: LegalSnapshotDependencies) {}

  execute(
    input: BuildLegalReleaseSnapshotInput,
  ): AppResultAsync<LegalReleaseSnapshotResult, BuildLegalReleaseSnapshotError> {
    return parseWebsiteId(input.websiteId).asyncAndThen((websiteId) => {
      const { tenantId } = input;
      const loadPages =
        input.pages !== undefined
          ? okAsync(input.pages)
          : this.deps.pageLegal.listPageCapabilities(websiteId);

      return this.deps.profiles.findByWebsiteId(websiteId, tenantId).andThen((stored) =>
        loadPages.map((pages) => {
          const effective = resolveEffectiveProfile({
            stored,
            websiteId,
            tenantId,
            hints: { websiteName: input.websiteName },
          });
          const { snapshot, blockingCount } = toSnapshotLegalWithEvaluation({
            profile: effective.profile,
            pages,
            settings: this.deps.settings,
          });
          return {
            snapshot,
            isPublishReady: effective.isPersisted && blockingCount === 0,
            blockingCount,
          };
        }),
      );
    });
  }
}
