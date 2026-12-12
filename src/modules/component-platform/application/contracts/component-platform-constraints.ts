/**
 * Domain constants and types that presentation legitimately needs (kind
 * names, record shapes, error codes, enum values). Re-exported here as the
 * application's contract so each is defined exactly once.
 */
export {
  COMPONENT_PLATFORM_ERROR_CODES,
  COMPONENT_PLATFORM_VALIDATION_CODES,
} from '../../domain/errors/component-platform-errors';
export type {
  ComponentPlatformErrorCode,
  ComponentPlatformValidationCode,
} from '../../domain/errors/component-platform-errors';
export { CONTENT_KINDS } from '../../domain/content/content-definitions';
export type { ContentKind, ContentOf } from '../../domain/content/content-definitions';
export { ALERT_SEVERITIES } from '../../domain/content/civic/alert.content';
export { WEEKDAYS } from '../../domain/content/civic/opening-hours-entry.content';
export { GRID_COLUMN_COUNTS, PROP_CONTROLS, PROP_GROUPS } from '../../domain/models/prop-field';
export type { GridColumnCount, PropControl, PropGroup } from '../../domain/models/prop-field';
export { COMPONENT_CATEGORIES } from '../../domain/models/component-definition';
export type { ComponentCategory } from '../../domain/models/component-definition';
export {
  COMPONENT_LEGAL_REQUIREMENT_IDS,
  isComponentLegalRequirementId,
} from '../../domain/models/component-legal';
export type { ComponentLegalRequirementId } from '../../domain/models/component-legal';
export { RENDER_MODES } from '../../domain/models/render-context';
export type { RenderContext, RenderMode } from '../../domain/models/render-context';
export type { RenderableNode } from '../../domain/models/renderable-node';
export { getComponentDefinition } from '../../domain/components/component-definitions';
export type {
  ComponentProps,
  RegisteredComponentName,
} from '../../domain/components/component-definitions';
export type { ContentSourceError } from '../../domain/ports/content-source.port';
export {
  pickDistribution,
  pickSeries,
} from '../../domain/content/smartcity/pick-smart-city-series';
export type {
  PickedDistribution,
  PickedSeries,
} from '../../domain/content/smartcity/pick-smart-city-series';
export { LIST_LIMITS, MAX_LIST_OFFSET } from '../../domain/content/list-scale';
export { PROP_LIMITS } from '../../domain/components/prop-limits';
export type { ContentProvenance } from '../../domain/models/content-provenance';
