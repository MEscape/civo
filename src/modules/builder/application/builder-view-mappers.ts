import type { ComponentLegalRequirementId } from '@modules/component-platform';

import { serializePageConfig } from '../domain/models/page-config';
import { collectNodeTypes } from '../domain/tree/tree-queries';

import type {
  EditorSessionView,
  PageSummaryView,
  PageView,
  SavedRevisionView,
} from './contracts/page-views';
import type { ReleasePageView } from './contracts/release-page-views';
import type { ComponentCatalog } from '../domain/models/component-catalog';
import type { Page, PageSummary } from '../domain/models/page';
import type { SavedRevision } from '../domain/models/page-revision';
import type { ReleasePage } from '../domain/models/release-page';
import type { PageLegalInspector } from '../domain/ports/page-legal-inspector.port';

// Fields are copied one by one on purpose: spreading a stored page would leak `tenantId`.
export function toPageSummaryView(summary: PageSummary): PageSummaryView {
  return {
    id: summary.id,
    websiteId: summary.websiteId,
    path: summary.path,
    title: summary.title,
    version: summary.version,
    createdAt: summary.createdAt,
    updatedAt: summary.updatedAt,
  };
}

export function toPageView(page: Page): PageView {
  return { ...toPageSummaryView(page), config: page.config };
}

export function toSavedRevisionView(revision: SavedRevision, page: PageSummary): SavedRevisionView {
  return {
    pageId: page.id,
    websiteId: page.websiteId,
    path: page.path,
    version: revision.version,
    savedAt: revision.savedAt,
  };
}

export function toReleasePageView(
  page: ReleasePage,
  legalInspector: PageLegalInspector<ComponentLegalRequirementId>,
): ReleasePageView {
  const { pageId, version, path, title, state } = page;
  if (state.status !== 'ready') {
    return { status: state.status, pageId, version, path, title };
  }
  return {
    status: 'ready',
    pageId,
    version,
    path,
    title,
    config: serializePageConfig(state.config),
    componentTypes: collectNodeTypes(state.config.children),
    legalRequirements: legalInspector.inspect(state.config.children),
  };
}

export function toEditorSessionView(input: {
  readonly page: Page;
  readonly canRestructure: boolean;
  readonly catalog: ComponentCatalog;
}): EditorSessionView {
  return {
    page: toPageView(input.page),
    canRestructure: input.canRestructure,
    components: input.catalog.descriptors,
  };
}
