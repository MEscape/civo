import type { TenantId } from '@modules/auth';

import {
  buildLegalDocumentContext,
  type LegalHostingDisclosure,
} from '../domain/models/legal-document-context';
import {
  evaluateWebsiteLegalCompliance,
  type PageLegalCapabilities,
  type WebsiteLegalEvaluation,
} from '../domain/models/legal-evaluation';
import {
  buildDefaultLegalProfile,
  DEFAULT_LEGAL_PROFILE_ID,
  type LegalProfile,
  type WebsiteLegalSeedHints,
} from '../domain/models/legal-profile';

import type {
  LegalEvaluationSummaryView,
  LegalProfileView,
  WebsiteLegalOverviewView,
} from './contracts/legal-views';
import type { LegalRuntimeSettings } from './legal-dependencies';
import type { WebsiteId } from '../domain/models/ids';

export const DEFAULT_FALLBACK_DATE = new Date('2026-01-01T00:00:00.000Z');

// Fields are copied explicitly so internal properties like `tenantId` can never leak into views.
export function toLegalProfileView(profile: LegalProfile): LegalProfileView {
  return {
    id: profile.id,
    websiteId: profile.websiteId,
    organizationName: profile.organizationName,
    legalForm: profile.legalForm,
    streetAddress: profile.streetAddress,
    postalCode: profile.postalCode,
    city: profile.city,
    country: profile.country,
    bundesland: profile.bundesland,
    entityKind: profile.entityKind,
    representatives: profile.representatives,
    email: profile.email,
    phone: profile.phone,
    fax: profile.fax,
    websiteUrl: profile.websiteUrl,
    registerCourt: profile.registerCourt,
    registerNumber: profile.registerNumber,
    vatId: profile.vatId,
    supervisoryAuthorityOverride: profile.supervisoryAuthorityOverride,
    contentResponsibleName: profile.contentResponsibleName,
    contentResponsibleAddress: profile.contentResponsibleAddress,
    dpoName: profile.dpoName,
    dpoEmail: profile.dpoEmail,
    dpoPhone: profile.dpoPhone,
    dpoAddress: profile.dpoAddress,
    accessibilityStatus: profile.accessibilityStatus,
    accessibilityMethod: profile.accessibilityMethod,
    accessibilityStatementDate: profile.accessibilityStatementDate,
    accessibilityReviewDate: profile.accessibilityReviewDate,
    nonAccessibleItems: profile.nonAccessibleItems,
    accessibilityFeedbackName: profile.accessibilityFeedbackName,
    accessibilityFeedbackEmail: profile.accessibilityFeedbackEmail,
    accessibilityFeedbackPhone: profile.accessibilityFeedbackPhone,
    accessibilityFeedbackAddress: profile.accessibilityFeedbackAddress,
    accessibilityFeedbackUrl: profile.accessibilityFeedbackUrl,
    externalMapsEnabled: profile.externalMapsEnabled,
    analyticsEnabled: profile.analyticsEnabled,
    analyticsProvider: profile.analyticsProvider,
    sessionReplayEnabled: profile.sessionReplayEnabled,
    marketingPixelsEnabled: profile.marketingPixelsEnabled,
    customProcessors: profile.customProcessors,
    updatedAt: profile.updatedAt,
  };
}

export interface ResolveEffectiveProfileOptions {
  readonly stored: LegalProfile | null;
  readonly websiteId: WebsiteId;
  readonly tenantId: TenantId;
  readonly hints: WebsiteLegalSeedHints;
}

export function resolveEffectiveProfile({
  stored,
  websiteId,
  tenantId,
  hints,
}: ResolveEffectiveProfileOptions): {
  readonly isPersisted: boolean;
  readonly profile: LegalProfile;
} {
  if (stored !== null) {
    return { isPersisted: true, profile: stored };
  }
  return {
    isPersisted: false,
    profile: buildDefaultLegalProfile({
      websiteId,
      tenantId,
      hints,
      fallbackId: DEFAULT_LEGAL_PROFILE_ID,
      updatedAt: DEFAULT_FALLBACK_DATE,
    }),
  };
}

function toEvaluationSummaryView(
  evaluation: WebsiteLegalEvaluation,
  infrastructure: LegalHostingDisclosure | undefined,
): LegalEvaluationSummaryView {
  return {
    activeCapabilities: evaluation.activeCapabilities,
    requiresMstvEditorialLead: evaluation.requiresMstvEditorialLead,
    requiresBfsgDisclosure: evaluation.requiresBfsgDisclosure,
    requiresExternalMapDisclosure: evaluation.requiresExternalMapDisclosure,
    consentConfig: evaluation.consentConfig,
    requiredActions: evaluation.requiredActions,
    blockingCount: evaluation.blockingCount,
    warningCount: evaluation.warningCount,
    dataProtectionAuthority: evaluation.authorities.dataProtectionAuthority,
    accessibilityEnforcementBody: evaluation.authorities.accessibilityEnforcementBody,
    accessibilityConciliationBody: evaluation.authorities.accessibilityConciliationBody,
    bfsgMarketSurveillanceBody: evaluation.authorities.bfsgMarketSurveillanceBody,
    infrastructure,
  };
}

export function toRuntimeDocumentOptions(settings: LegalRuntimeSettings) {
  return {
    auditRetentionDays: settings.auditRetentionDays,
    bookingRetentionDays: settings.bookingRetentionDays,
    sessionExpiresInSeconds: settings.sessionExpiresInSeconds,
    infrastructure: settings.infrastructure,
  };
}

export function toWebsiteLegalOverviewView(input: {
  readonly websiteName: string;
  readonly isPersisted: boolean;
  readonly profile: LegalProfile;
  readonly pages: readonly PageLegalCapabilities[];
  readonly settings: LegalRuntimeSettings;
}): WebsiteLegalOverviewView {
  const evaluation = evaluateWebsiteLegalCompliance(input.profile, input.pages, {
    runtimeExternalMapsAllowed: input.settings.externalMapsAllowed,
    websiteScope: input.profile.websiteId,
  });

  return {
    websiteId: input.profile.websiteId,
    websiteName: input.websiteName,
    isPersistedProfile: input.isPersisted,
    profile: toLegalProfileView(input.profile),
    evaluation: toEvaluationSummaryView(evaluation, input.settings.infrastructure),
    documentContext: buildLegalDocumentContext(
      input.profile,
      evaluation,
      toRuntimeDocumentOptions(input.settings),
    ),
  };
}
