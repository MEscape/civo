import { ok, type AppResult } from '@lib/result';

import { toLegalProfileId, toWebsiteId } from '../../domain/models/ids';
import {
  buildLegalDocumentContext,
  type LegalDocumentContext,
} from '../../domain/models/legal-document-context';
import { evaluateWebsiteLegalCompliance } from '../../domain/models/legal-evaluation';
import { buildDefaultLegalProfile, type LegalProfile } from '../../domain/models/legal-profile';
import { DEFAULT_FALLBACK_DATE, toRuntimeDocumentOptions } from '../legal-view-mappers';

import type { LegalDocumentKind } from '../contracts/legal-constraints';
import type { GetPlatformLegalDocumentInput } from '../contracts/legal-inputs';
import type { PlatformLegalDependencies } from '../legal-dependencies';

const PLATFORM_WEBSITE_ID = toWebsiteId('civo-platform');
const PLATFORM_PROFILE_ID = toLegalProfileId('00000000-0000-0000-0000-000000000001');

export interface PlatformLegalDocumentView {
  readonly kind: LegalDocumentKind;
  readonly isDraft: boolean;
  readonly documentContext: LegalDocumentContext;
}

function mergeOperatorProfile(baseProfile: LegalProfile, deps: PlatformLegalDependencies) {
  const op = deps.platformOperator;
  return {
    ...baseProfile,
    ...(op !== undefined
      ? {
          organizationName: op.name,
          legalForm: op.legalForm,
          entityKind: op.entityKind,
          country: op.country,
          bundesland: op.bundesland,
          streetAddress: op.streetAddress,
          postalCode: op.postalCode,
          city: op.city,
          representatives: op.representatives,
          email: op.email,
          phone: op.phone,
          websiteUrl: op.websiteUrl,
          registerCourt: op.registerCourt,
          registerNumber: op.registerNumber,
          vatId: op.vatId,
          dpoName: op.dpoName,
          dpoEmail: op.dpoEmail,
          dpoPhone: op.dpoPhone,
          dpoAddress: op.dpoAddress,
          contentResponsibleName: op.contentResponsibleName,
          contentResponsibleAddress: op.contentResponsibleAddress,
          accessibilityFeedbackEmail: op.accessibilityFeedbackEmail,
          accessibilityFeedbackUrl: op.accessibilityFeedbackUrl,
        }
      : {}),
    externalMapsEnabled: deps.settings.externalMapsAllowed,
    analyticsEnabled: deps.settings.analyticsEnabled ?? false,
    analyticsProvider: deps.settings.analyticsProvider ?? null,
    sessionReplayEnabled: deps.settings.sessionReplayEnabled ?? false,
  };
}

/**
 * Builds the platform-wide legal document context (operator notice, privacy, accessibility,
 * cookies, terms) for Civo's manager/platform domain, leaving localization to presentation.
 *
 * @authorization public Serves platform-wide statutory legal disclosures rendered from runtime environment configuration.
 * @rate-limit none Pure in-memory evaluation from immutable platform settings; touches no store and holds no tenant state.
 */
export class GetPlatformLegalDocument {
  constructor(private readonly deps: PlatformLegalDependencies) {}

  execute(input: GetPlatformLegalDocumentInput): AppResult<PlatformLegalDocumentView, never> {
    const op = this.deps.platformOperator;
    const baseProfile = buildDefaultLegalProfile({
      websiteId: PLATFORM_WEBSITE_ID,
      tenantId: this.deps.platformTenantId,
      hints: {
        websiteName: op?.name ?? 'Civo Platform',
        country: op?.country ?? 'DE',
        bundesland: op?.bundesland ?? 'DE-BY',
        entityKind: op?.entityKind ?? 'private_organization',
      },
      fallbackId: PLATFORM_PROFILE_ID,
      updatedAt: DEFAULT_FALLBACK_DATE,
    });

    const profile = mergeOperatorProfile(baseProfile, this.deps);
    const platformPages = this.deps.settings.externalMapsAllowed
      ? [
          {
            pageId: 'platform-maps',
            path: '/websites',
            title: 'Maps',
            capabilities: ['external_map_tiles' as const],
          },
        ]
      : [];

    const evaluation = evaluateWebsiteLegalCompliance(profile, platformPages, {
      runtimeExternalMapsAllowed: this.deps.settings.externalMapsAllowed,
      websiteScope: PLATFORM_WEBSITE_ID,
    });

    const documentContext = buildLegalDocumentContext(
      profile,
      evaluation,
      toRuntimeDocumentOptions(this.deps.settings),
    );

    return ok({
      kind: input.kind,
      isDraft: evaluation.blockingCount > 0 || op === undefined,
      documentContext,
    });
  }
}
