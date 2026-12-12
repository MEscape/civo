import { isBlank } from '@lib/utils';

import type { LegalProfileFields } from './legal-profile';

export const REQUIRED_LEGAL_ACTION_SEVERITIES = ['blocking', 'warning', 'info'] as const;
export type RequiredLegalActionSeverity = (typeof REQUIRED_LEGAL_ACTION_SEVERITIES)[number];

export type RequiredLegalActionCode =
  | 'missing_controller_identity'
  | 'missing_controller_contact'
  | 'missing_mstv_responsible'
  | 'missing_commercial_register'
  | 'missing_public_dpo'
  | 'missing_accessibility_feedback'
  | 'missing_accessibility_dates'
  | 'missing_analytics_provider'
  | 'missing_processor_safeguards'
  | 'external_maps_disclosure_active'
  | 'session_replay_high_risk'
  | 'bfsg_compliance_required'
  | 'bavaria_authority_split_public'
  | 'bavaria_authority_split_private';

export interface RequiredLegalAction {
  readonly id: RequiredLegalActionCode;
  readonly severity: RequiredLegalActionSeverity;
  readonly code: RequiredLegalActionCode;
}

export interface LegalActionContextFlags {
  readonly requiresMstv: boolean;
  readonly requiresBfsg: boolean;
  readonly requiresExternalMaps: boolean;
}

function pushAction(
  actions: RequiredLegalAction[],
  condition: boolean,
  entry: Pick<RequiredLegalAction, 'code' | 'severity'>,
): void {
  if (condition) {
    actions.push({ id: entry.code, code: entry.code, severity: entry.severity });
  }
}

const REGISTER_REQUIRING_FORMS =
  /\b(gmbh|ug|ag|ohg|kg|kgaa|e\.?\s?v\.?|e\.?\s?g\.?|partg|stiftung)\b/i;

function needsCommercialRegisterCompletion(profile: LegalProfileFields): boolean {
  if (profile.entityKind !== 'private_organization') {
    return false;
  }
  const hasCourt = !isBlank(profile.registerCourt);
  const hasNumber = !isBlank(profile.registerNumber);
  if (hasCourt !== hasNumber) {
    return true;
  }
  return REGISTER_REQUIRING_FORMS.test(profile.legalForm) && (!hasCourt || !hasNumber);
}

function collectIdentityAndContactActions(
  actions: RequiredLegalAction[],
  profile: LegalProfileFields,
  flags: LegalActionContextFlags,
): void {
  const missingIdentity =
    isBlank(profile.organizationName) ||
    isBlank(profile.streetAddress) ||
    isBlank(profile.postalCode) ||
    isBlank(profile.city) ||
    isBlank(profile.representatives);

  pushAction(actions, missingIdentity, {
    code: 'missing_controller_identity',
    severity: 'blocking',
  });
  pushAction(actions, isBlank(profile.email) || isBlank(profile.phone), {
    code: 'missing_controller_contact',
    severity: 'blocking',
  });
  pushAction(
    actions,
    flags.requiresMstv &&
      (isBlank(profile.contentResponsibleName) || isBlank(profile.contentResponsibleAddress)),
    { code: 'missing_mstv_responsible', severity: 'blocking' },
  );
  pushAction(actions, needsCommercialRegisterCompletion(profile), {
    code: 'missing_commercial_register',
    severity: 'warning',
  });
  pushAction(actions, profile.entityKind === 'public_body' && isBlank(profile.dpoEmail), {
    code: 'missing_public_dpo',
    severity: 'warning',
  });
}

function collectAccessibilityAndTrackingActions(
  actions: RequiredLegalAction[],
  profile: LegalProfileFields,
  flags: LegalActionContextFlags,
): void {
  pushAction(
    actions,
    isBlank(profile.accessibilityFeedbackEmail) && isBlank(profile.accessibilityFeedbackUrl),
    { code: 'missing_accessibility_feedback', severity: 'warning' },
  );
  pushAction(actions, profile.accessibilityStatementDate === null, {
    code: 'missing_accessibility_dates',
    severity: 'info',
  });
  pushAction(actions, flags.requiresExternalMaps, {
    code: 'external_maps_disclosure_active',
    severity: 'info',
  });
  pushAction(actions, profile.analyticsEnabled && isBlank(profile.analyticsProvider), {
    code: 'missing_analytics_provider',
    severity: 'warning',
  });
  pushAction(
    actions,
    profile.customProcessors.some((proc) => isBlank(proc.safeguards)),
    { code: 'missing_processor_safeguards', severity: 'warning' },
  );
  pushAction(actions, profile.sessionReplayEnabled, {
    code: 'session_replay_high_risk',
    severity: 'warning',
  });
}

function collectJurisdictionNotices(
  actions: RequiredLegalAction[],
  profile: LegalProfileFields,
  flags: LegalActionContextFlags,
): void {
  pushAction(actions, flags.requiresBfsg, {
    code: 'bfsg_compliance_required',
    severity: 'info',
  });

  if (profile.bundesland === 'DE-BY') {
    const code =
      profile.entityKind === 'public_body'
        ? 'bavaria_authority_split_public'
        : 'bavaria_authority_split_private';
    pushAction(actions, true, { code, severity: 'info' });
  }
}

export function collectRequiredActions(
  profile: LegalProfileFields,
  flags: LegalActionContextFlags,
): readonly RequiredLegalAction[] {
  const actions: RequiredLegalAction[] = [];
  collectIdentityAndContactActions(actions, profile, flags);
  collectAccessibilityAndTrackingActions(actions, profile, flags);
  collectJurisdictionNotices(actions, profile, flags);
  return actions;
}
