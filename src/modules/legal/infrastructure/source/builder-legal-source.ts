import type { ReleasePageView } from '@modules/builder';

import type { InfrastructureAppError } from '@lib/errors';
import { errAsync, type AppResultAsync } from '@lib/result';

import { legalSourceFailed } from '../../domain/errors/legal-errors';

import type { WebsiteId } from '../../domain/models/ids';
import type { PageLegalCapabilities } from '../../domain/models/legal-evaluation';
import type { WebsitePageLegalSource } from '../../domain/ports/website-page-legal-source.port';

/** Adapts `@modules/builder` release page inspection to `legal` capability discovery. */
export class BuilderLegalSource implements WebsitePageLegalSource {
  constructor(
    private readonly listReleasePages: (
      websiteId: string,
    ) => AppResultAsync<readonly ReleasePageView[]>,
  ) {}

  listPageCapabilities(
    websiteId: WebsiteId,
  ): AppResultAsync<readonly PageLegalCapabilities[], InfrastructureAppError> {
    return this.listReleasePages(websiteId)
      .map((pages): readonly PageLegalCapabilities[] =>
        pages.map((page) => ({
          pageId: page.pageId,
          path: page.path,
          title: page.title,
          capabilities:
            page.status === 'ready' && Array.isArray(page.legalRequirements)
              ? page.legalRequirements
              : [],
        })),
      )
      .orElse((error) => errAsync(legalSourceFailed(error)));
  }
}
