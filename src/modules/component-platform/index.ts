/**
 * Server-side public API of the component-platform module: the catalog of
 * components, the page renderer, and the facts a release pins. Other modules
 * and framework entry points import from here and nowhere deeper. Browser
 * code imports from `./client`.
 */
export {
  collectNodesLegalRequirements,
  getComponentPlatformQueries,
  renderPageNodes,
  renderPublishedSitePage,
} from './composition';

export {
  COMPONENT_LEGAL_REQUIREMENT_IDS,
  isComponentLegalRequirementId,
} from './application/contracts/component-platform-constraints';

export { default as enComponentPlatform } from './presentation/i18n/en.json';
export { default as deComponentPlatform } from './presentation/i18n/de.json';

export type {
  CatalogBoundsView,
  CatalogFieldView,
  ComponentCatalogEntry,
  ComponentReleaseInfo,
} from './application/contracts/catalog-views';
export type {
  ContentCategoriesRequest,
  ContentCategoriesView,
} from './application/contracts/content-views';
export type {
  ComponentCategory,
  ComponentLegalRequirementId,
  ContentKind,
  PropControl,
  PropGroup,
  RenderContext,
  RenderableNode,
} from './application/contracts/component-platform-constraints';

export { loadComponentLabels } from './composition';
