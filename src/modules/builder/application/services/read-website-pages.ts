import type { TenantId } from '@modules/auth';

import type { InfrastructureAppError } from '@lib/errors';
import type { PageRequest } from '@lib/pagination';
import { okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { MAX_RELEASE_PAGES, PAGE_LIST_LIMITS } from '../builder-limits';

import type { WebsiteId } from '../../domain/models/ids';
import type { PageListItem } from '../../domain/models/page';
import type { PageRepository } from '../../domain/ports/page.repository';

/** The pages read for an answer, and whether it misses some: more than were read, or an unreadable one. */
interface PagesRead {
  readonly pages: readonly PageListItem[];
  readonly isTruncated: boolean;
}

/**
 * Every page of a website, in the tenant-scoped slices the page list uses, never more than the
 * release bound: a website past it is answered from its first pages and says so (`isTruncated`).
 * So does one with a page whose saved config cannot be read: what that page uses is unknown, and
 * a dataset, map or file must never be called unused, or be deleted, on such an answer.
 */
export function readWebsitePages(
  pages: PageRepository,
  scope: { readonly websiteId: WebsiteId; readonly tenantId: TenantId },
): AppResultAsync<PagesRead, InfrastructureAppError> {
  const readFrom = (
    request: PageRequest,
    read: readonly PageListItem[],
  ): AppResultAsync<PagesRead, InfrastructureAppError> =>
    pages.listByWebsite(scope.websiteId, scope.tenantId, request).andThen((slice) => {
      const all = [...read, ...slice.items];
      const hasMore = slice.page < slice.pageCount;
      return hasMore && all.length < MAX_RELEASE_PAGES
        ? readFrom({ ...request, page: request.page + 1 }, all)
        : okAsync({
            pages: all,
            isTruncated: hasMore || all.some((page) => page.config === null),
          });
    });
  return readFrom({ page: 1, pageSize: PAGE_LIST_LIMITS.maxPageSize }, []);
}
