import { buildLegalDocumentContext } from '../../domain/models/legal-document-context';
import {
  evaluateWebsiteLegalCompliance,
  type PageLegalCapabilities,
} from '../../domain/models/legal-evaluation';
import { toRuntimeDocumentOptions } from '../legal-view-mappers';

import type { LegalProfile } from '../../domain/models/legal-profile';
import type { SnapshotLegal } from '../contracts/legal-snapshot';
import type { LegalRuntimeSettings } from '../legal-dependencies';

export interface SnapshotLegalInput {
  readonly profile: LegalProfile;
  readonly pages: readonly PageLegalCapabilities[];
  readonly settings: LegalRuntimeSettings;
}

export function toSnapshotLegalWithEvaluation(input: SnapshotLegalInput): {
  readonly snapshot: SnapshotLegal;
  readonly blockingCount: number;
} {
  const evaluation = evaluateWebsiteLegalCompliance(input.profile, input.pages, {
    runtimeExternalMapsAllowed: input.settings.externalMapsAllowed,
    websiteScope: input.profile.websiteId,
  });
  const { dataProtectionAuthority, accessibilityEnforcementBody } = evaluation.authorities;

  return {
    blockingCount: evaluation.blockingCount,
    snapshot: {
      schemaVersion: 1,
      profileSummary: {
        organizationName: input.profile.organizationName,
        legalForm: input.profile.legalForm,
        streetAddress: input.profile.streetAddress,
        postalCode: input.profile.postalCode,
        city: input.profile.city,
        country: input.profile.country,
        bundesland: input.profile.bundesland,
        entityKind: input.profile.entityKind,
        email: input.profile.email,
        phone: input.profile.phone,
        supervisoryAuthorityName: dataProtectionAuthority.name,
        supervisoryAuthorityUrl: dataProtectionAuthority.websiteUrl,
        accessibilityEnforcementName: accessibilityEnforcementBody.name,
        accessibilityEnforcementUrl: accessibilityEnforcementBody.websiteUrl,
      },
      activeCapabilities: evaluation.activeCapabilities.map((item) => item.capability),
      consentConfig: evaluation.consentConfig,
      documentContext: buildLegalDocumentContext(
        input.profile,
        evaluation,
        toRuntimeDocumentOptions(input.settings),
      ),
    },
  };
}

export function toSnapshotLegal(input: SnapshotLegalInput): SnapshotLegal {
  return toSnapshotLegalWithEvaluation(input).snapshot;
}
