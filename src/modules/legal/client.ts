/** Browser-safe public API of `@modules/legal`: actions, components, DTOs, schemas, constraints, and routes only. */

export { saveLegalProfileAction } from './presentation/actions/save-legal-profile-action';
export {
  NewWebsiteLegalPanel,
  type NewWebsiteLegalSelection,
} from './presentation/components/new-website-legal-panel';
export type { LegalProfileDto } from './presentation/dto/legal-dto';
export { legalRoutes } from './presentation/routes';
export {
  ACCESSIBILITY_METHODS,
  ACCESSIBILITY_STATUSES,
  BUNDESLAND_CODES,
  JURISDICTION_COUNTRIES,
  LEGAL_DOCUMENT_KINDS,
  LEGAL_ENTITY_KINDS,
  LEGAL_ERROR_CODES,
  isBundeslandCode,
  isJurisdictionCountry,
  isLegalEntityKind,
} from './application/contracts/legal-constraints';
export type {
  AccessibilityMethod,
  AccessibilityStatus,
  BundeslandCode,
  JurisdictionCountry,
  LegalDocumentKind,
  LegalEntityKind,
} from './application/contracts/legal-constraints';
