import type { ComponentLegalRequirementId } from '@modules/component-platform';

import type { BundeslandCode, JurisdictionCountry, LegalEntityKind } from './legal-constraints';
import type { DerivedConsentConfig, LegalDocumentContext } from './legal-views';

/**
 * Immutable, language-neutral legal snapshot stored inside a published `WebsiteRelease`
 * so public legal pages (rendered in any active UI locale), cookie consent categories,
 * and footer disclosures match what was actually published rather than draft builder edits.
 */
export interface SnapshotLegal {
  readonly schemaVersion: 1;
  readonly profileSummary: {
    readonly organizationName: string;
    readonly legalForm: string;
    readonly streetAddress: string;
    readonly postalCode: string;
    readonly city: string;
    readonly country: JurisdictionCountry;
    readonly bundesland: BundeslandCode;
    readonly entityKind: LegalEntityKind;
    readonly email: string;
    readonly phone: string;
    readonly supervisoryAuthorityName: string;
    readonly supervisoryAuthorityUrl: string;
    readonly accessibilityEnforcementName: string;
    readonly accessibilityEnforcementUrl: string;
  };
  readonly activeCapabilities: readonly ComponentLegalRequirementId[];
  readonly consentConfig: DerivedConsentConfig;
  readonly documentContext: LegalDocumentContext;
}
