import type { LegalProfileDraft } from '../../src/modules/legal/domain/models/legal-profile';

/**
 * Primary-source verified reference legal profile for Stadt Würzburg (`wuerzburg.de`).
 * Used exclusively by the development database seed so zero example tenant data is hardcoded in `src/`.
 */
export const WUERZBURG_LEGAL_PROFILE_CONFIG: LegalProfileDraft = {
  organizationName: 'Stadt Würzburg',
  legalForm: 'Körperschaft des öffentlichen Rechts',
  streetAddress: 'Rückermainstraße 2',
  postalCode: '97070',
  city: 'Würzburg',
  country: 'DE',
  bundesland: 'DE-BY',
  entityKind: 'public_body',
  representatives: 'Oberbürgermeister Martin Heilig',
  email: 'info@stadt.wuerzburg.de',
  phone: '+49 931 37-0',
  fax: '+49 931 37-3373',
  websiteUrl: 'https://www.wuerzburg.de',
  registerCourt: null,
  registerNumber: null,
  vatId: 'DE 134187699',
  supervisoryAuthorityOverride:
    'Regierung von Unterfranken, Peterplatz 9, 97070 Würzburg (Rechtsaufsicht nach BayGO)',
  contentResponsibleName:
    'Christian Weiß (Gesamtkoordination), Georg Wagenbrenner (Presse & Öffentlichkeitsarbeit), Björn Rudek (Tourismus)',
  contentResponsibleAddress: 'Rückermainstraße 2, 97070 Würzburg',
  dpoName: 'Behördlicher Datenschutzbeauftragter der Stadt Würzburg',
  dpoEmail: 'datenschutz@stadt.wuerzburg.de',
  dpoPhone: '+49 931 37-2629',
  dpoAddress: 'Rückermainstraße 2, 97070 Würzburg',
  accessibilityStatus: 'partially_compliant',
  accessibilityMethod: 'self_assessment',
  accessibilityStatementDate: '2025-05-01',
  accessibilityReviewDate: '2025-05-01',
  nonAccessibleItems:
    'Ältere PDF-Dokumente aus dem Ratsinformationssystem, historische Geodatenkarten sowie eingebettete Formulare von Drittanbietern befinden sich in schrittweiser Anpassung nach BayDiV und WCAG 2.1 AA.',
  accessibilityFeedbackName: 'Simone Haberer (Inklusionsbeauftragte der Stadt Würzburg)',
  accessibilityFeedbackEmail: 'inklusion@stadt.wuerzburg.de',
  accessibilityFeedbackPhone: '+49 931 37-2462',
  accessibilityFeedbackAddress: 'Karmelitenstraße 43, 97080 Würzburg',
  accessibilityFeedbackUrl:
    'https://onlineservice.stadt.wuerzburg.de/frontend-server/form/alias/1/barriere-melden/',
  externalMapsEnabled: false,
  analyticsEnabled: false,
  analyticsProvider: null,
  sessionReplayEnabled: false,
  marketingPixelsEnabled: false,
  customProcessors: [],
};
