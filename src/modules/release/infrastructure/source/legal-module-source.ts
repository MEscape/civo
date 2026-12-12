import type { TenantId } from '@modules/auth';
import type { ComponentLegalRequirementId } from '@modules/component-platform';
import type {
  BuildLegalReleaseSnapshotInput,
  LegalReleaseSnapshotResult,
  PageLegalCapabilities,
} from '@modules/legal';

import type { AppError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { isJsonRecord } from '@lib/utils';

import { releaseSourceFailed } from '../../domain/errors/release-errors';
import { toStoredJson } from '../../domain/models/stored-json';

import type { WebsiteId } from '../../domain/models/ids';
import type {
  BuiltLegalSnapshot,
  LegalSnapshotSource,
  LegalSnapshotSourceError,
} from '../../domain/ports/legal-snapshot-source.port';
import type { PublishablePage } from '../../domain/publishing/publishable';

function toLegalSourceError(error: AppError): LegalSnapshotSourceError {
  if (error.kind === 'validation' || error.kind === 'infrastructure') {
    return error;
  }
  return releaseSourceFailed(error);
}

/**
 * The release module's adapter to `@modules/legal`, converting the composed legal
 * snapshot into opaque JSON (`SnapshotLegalConfig`) so release domains stay free
 * of legal rules and document schemas.
 */
export class LegalModuleSource implements LegalSnapshotSource {
  constructor(
    private readonly buildLegalSnapshot: (
      input: BuildLegalReleaseSnapshotInput,
    ) => AppResultAsync<LegalReleaseSnapshotResult>,
    private readonly isRequirementId?: (value: string) => value is ComponentLegalRequirementId,
    private readonly validateStoredLegal: (raw: unknown) => boolean = isJsonRecord,
  ) {}

  isValidStored(raw: unknown): boolean {
    return this.validateStoredLegal(raw);
  }

  private toPageLegalCapabilities(
    pages: readonly PublishablePage[] | undefined,
  ): readonly PageLegalCapabilities[] | undefined {
    if (pages === undefined || this.isRequirementId === undefined) {
      return undefined;
    }
    const isValidRequirement = this.isRequirementId;
    return pages.map((page) => ({
      pageId: page.pageId ?? page.path,
      path: page.path,
      title: page.title,
      capabilities:
        page.status === 'ready' ? (page.legalRequirements ?? []).filter(isValidRequirement) : [],
    }));
  }

  buildForWebsite(input: {
    readonly websiteId: WebsiteId;
    readonly tenantId: TenantId;
    readonly websiteName: string;
    readonly pages?: readonly PublishablePage[] | undefined;
  }): AppResultAsync<BuiltLegalSnapshot, LegalSnapshotSourceError> {
    const pageCapabilities = this.toPageLegalCapabilities(input.pages);

    return this.buildLegalSnapshot({
      websiteId: input.websiteId,
      tenantId: input.tenantId,
      websiteName: input.websiteName,
      ...(pageCapabilities !== undefined ? { pages: pageCapabilities } : {}),
    })
      .mapErr(toLegalSourceError)
      .andThen((built) => {
        const stored = toStoredJson(built.snapshot);
        if (!isJsonRecord(stored)) {
          return errAsync(releaseSourceFailed(new Error('Legal snapshot is not a JSON object.')));
        }
        return okAsync({
          snapshot: stored,
          isPublishReady: built.isPublishReady,
          blockingCount: built.blockingCount,
        });
      });
  }
}
