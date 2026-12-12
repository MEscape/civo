import type { LegalProfileView } from '../../application/contracts/legal-views';

/** JSON-safe representation of a saved website legal profile returned by Server Actions. */
export interface LegalProfileDto extends Omit<LegalProfileView, 'updatedAt'> {
  readonly updatedAt: string;
}

export function toLegalProfileDto(view: LegalProfileView): LegalProfileDto {
  return {
    id: view.id,
    websiteId: view.websiteId,
    organizationName: view.organizationName,
    legalForm: view.legalForm,
    streetAddress: view.streetAddress,
    postalCode: view.postalCode,
    city: view.city,
    country: view.country,
    bundesland: view.bundesland,
    entityKind: view.entityKind,
    representatives: view.representatives,
    email: view.email,
    phone: view.phone,
    fax: view.fax,
    websiteUrl: view.websiteUrl,
    registerCourt: view.registerCourt,
    registerNumber: view.registerNumber,
    vatId: view.vatId,
    supervisoryAuthorityOverride: view.supervisoryAuthorityOverride,
    contentResponsibleName: view.contentResponsibleName,
    contentResponsibleAddress: view.contentResponsibleAddress,
    dpoName: view.dpoName,
    dpoEmail: view.dpoEmail,
    dpoPhone: view.dpoPhone,
    dpoAddress: view.dpoAddress,
    accessibilityStatus: view.accessibilityStatus,
    accessibilityMethod: view.accessibilityMethod,
    accessibilityStatementDate: view.accessibilityStatementDate,
    accessibilityReviewDate: view.accessibilityReviewDate,
    nonAccessibleItems: view.nonAccessibleItems,
    accessibilityFeedbackName: view.accessibilityFeedbackName,
    accessibilityFeedbackEmail: view.accessibilityFeedbackEmail,
    accessibilityFeedbackPhone: view.accessibilityFeedbackPhone,
    accessibilityFeedbackAddress: view.accessibilityFeedbackAddress,
    accessibilityFeedbackUrl: view.accessibilityFeedbackUrl,
    externalMapsEnabled: view.externalMapsEnabled,
    analyticsEnabled: view.analyticsEnabled,
    analyticsProvider: view.analyticsProvider,
    sessionReplayEnabled: view.sessionReplayEnabled,
    marketingPixelsEnabled: view.marketingPixelsEnabled,
    customProcessors: view.customProcessors,
    updatedAt: view.updatedAt.toISOString(),
  };
}
