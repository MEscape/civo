import type { AuthorityContact } from './legal-constraints';
import type {
  LegalDocumentCapabilityClause,
  LegalDocumentContext,
  LegalHostingDisclosure,
  LegalSessionDuration,
} from '../../domain/models/legal-document-context';
import type {
  ActiveLegalCapability,
  DerivedConsentCategoryConfig,
  DerivedConsentConfig,
  PageLegalCapabilities,
  RequiredLegalAction,
  RequiredLegalActionSeverity,
} from '../../domain/models/legal-evaluation';
import type { CustomProcessor, LegalProfileFields } from '../../domain/models/legal-profile';

export type {
  ActiveLegalCapability,
  CustomProcessor,
  DerivedConsentCategoryConfig,
  DerivedConsentConfig,
  LegalDocumentCapabilityClause,
  LegalDocumentContext,
  LegalHostingDisclosure,
  LegalSessionDuration,
  PageLegalCapabilities,
  RequiredLegalAction,
  RequiredLegalActionSeverity,
};

export interface LegalProfileView extends LegalProfileFields {
  readonly id: string;
  readonly websiteId: string;
  readonly updatedAt: Date;
}

export interface LegalEvaluationSummaryView {
  readonly activeCapabilities: readonly ActiveLegalCapability[];
  readonly requiresMstvEditorialLead: boolean;
  readonly requiresBfsgDisclosure: boolean;
  readonly requiresExternalMapDisclosure: boolean;
  readonly consentConfig: DerivedConsentConfig;
  readonly requiredActions: readonly RequiredLegalAction[];
  readonly blockingCount: number;
  readonly warningCount: number;
  readonly dataProtectionAuthority: AuthorityContact;
  readonly accessibilityEnforcementBody: AuthorityContact;
  readonly accessibilityConciliationBody: AuthorityContact | null;
  readonly bfsgMarketSurveillanceBody: AuthorityContact | null;
  readonly infrastructure?: LegalHostingDisclosure | undefined;
}

export interface WebsiteLegalOverviewView {
  readonly websiteId: string;
  readonly websiteName: string;
  readonly isPersistedProfile: boolean;
  readonly profile: LegalProfileView;
  readonly evaluation: LegalEvaluationSummaryView;
  readonly documentContext: LegalDocumentContext;
}
