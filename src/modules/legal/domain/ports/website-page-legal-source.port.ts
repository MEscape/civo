import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { WebsiteId } from '../models/ids';
import type { PageLegalCapabilities } from '../models/legal-evaluation';

export interface WebsitePageLegalSource {
  listPageCapabilities(
    websiteId: WebsiteId,
  ): AppResultAsync<readonly PageLegalCapabilities[], InfrastructureAppError>;
}
