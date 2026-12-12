/**
 * Server-side public API of the `@modules/legal` module. Other modules and framework
 * entry points must import from here and nowhere deeper. Browser components import
 * from `./client` instead.
 */

export {
  buildLegalReleaseSnapshot,
  getLegalCommands,
  getLegalQueries,
  getPlatformLegalDocument,
  isValidStoredLegalSnapshot,
  provisionInitialLegalProfile,
  restoreStoredLegalSnapshot,
} from './composition';

export {
  ACCESSIBILITY_METHODS,
  ACCESSIBILITY_STATUSES,
  BUNDESLAND_CODES,
  JURISDICTION_COUNTRIES,
  LEGAL_DOCUMENT_KINDS,
  LEGAL_ENTITY_KINDS,
  LEGAL_ERROR_CODES,
  LEGAL_VALIDATION_CODES,
  PLATFORM_LEGAL_DOCUMENT_KINDS,
  getBundeslandAuthority,
  isAccessibilityMethod,
  isAccessibilityStatus,
  isBundeslandCode,
  isJurisdictionCountry,
  isLegalDocumentKind,
  isLegalEntityKind,
} from './application/contracts/legal-constraints';
export type {
  AccessibilityMethod,
  AccessibilityStatus,
  AuthorityContact,
  BundeslandCode,
  BundeslandLegalFramework,
  JurisdictionCountry,
  LegalDocumentKind,
  LegalEntityKind,
  LegalErrorCode,
  LegalValidationCode,
  PlatformLegalKey,
} from './application/contracts/legal-constraints';

export type { ProvisionInitialLegalProfileError } from './application/commands/provision-initial-legal-profile';
export type {
  BuildLegalReleaseSnapshotInput,
  CustomProcessor,
  GetPlatformLegalDocumentInput,
  ProvisionInitialLegalProfileInput,
  SaveLegalProfileInput,
} from './application/contracts/legal-inputs';
export type { SnapshotLegal } from './application/contracts/legal-snapshot';
export type { LegalReleaseSnapshotResult } from './application/queries/build-legal-release-snapshot';
export type {
  ActiveLegalCapability,
  DerivedConsentCategoryConfig,
  DerivedConsentConfig,
  LegalDocumentContext,
  LegalEvaluationSummaryView,
  LegalHostingDisclosure,
  LegalProfileView,
  PageLegalCapabilities,
  RequiredLegalAction,
  RequiredLegalActionSeverity,
  WebsiteLegalOverviewView,
} from './application/contracts/legal-views';
export type {
  ComposedLegalDocument,
  ComposedLegalSection,
} from './presentation/documents/legal-document-types';
export {
  composeLocalizedLegalDocument,
  composePublishedLegalDocument,
  renderAllLegalDocuments,
  renderLegalDocument,
} from './presentation/documents/compose-localized-documents';

export { LegalAdministration } from './presentation/components/legal-administration';
export { LegalOverviewTile } from './presentation/components/legal-overview-tile';
export { PublicLegalDocumentView } from './presentation/components/public-legal-document-view';
export { PublicSiteLegalFooter } from './presentation/components/public-site-legal-footer';
export { legalRoutes, resolvePublicLegalDocumentKind } from './presentation/routes';

export { default as enLegal } from './presentation/i18n/en.json';
export { default as deLegal } from './presentation/i18n/de.json';
