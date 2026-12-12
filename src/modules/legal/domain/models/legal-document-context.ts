import type { ComponentLegalRequirementId } from '@modules/component-platform';

import { SECONDS_PER_DAY, SECONDS_PER_HOUR } from '@lib/utils';

import { getBundeslandAuthority, type ResolvedSupervisoryAuthorities } from './bundesland-registry';

import type { BundeslandCode } from './jurisdiction';
import type { DerivedConsentConfig, WebsiteLegalEvaluation } from './legal-evaluation';
import type { LegalProfileFields } from './legal-profile';
import type { ThirdCountryTransferKind } from './legal-requirement-catalog';

export interface LegalHostingDisclosure {
  readonly hostingProvider: string;
  readonly hostingRegion: string;
  readonly hostingCountry: string;
  readonly hostingSafeguards: string;
  readonly cdnProvider: string;
  readonly cdnRegion: string;
  readonly cdnSafeguards: string;
  readonly databaseProvider: string;
  readonly databaseRegion: string;
  readonly storageProvider: string;
  readonly storageRegion: string;
  readonly redisProvider: string;
  readonly redisRegion: string;
  readonly mailProviderName: string;
  readonly mailRegion: string;
}

export interface LegalDocumentRuntimeOptions {
  readonly auditRetentionDays: number;
  readonly bookingRetentionDays: number;
  readonly sessionExpiresInSeconds?: number | undefined;
  readonly infrastructure?: LegalHostingDisclosure | undefined;
}

export interface LegalDocumentCapabilityClause {
  readonly capability: ComponentLegalRequirementId;
  readonly thirdCountryTransferKind: ThirdCountryTransferKind | null;
  readonly pagePaths: readonly string[];
}

export interface LegalSessionDuration {
  readonly unit: 'day' | 'hour';
  readonly count: number;
}

/**
 * Language-neutral legal document model assembled from domain rules, resolved
 * authorities, active capabilities, and runtime infrastructure. Localized prose
 * rendering belongs strictly in the presentation layer.
 */
export interface LegalDocumentContext {
  readonly profile: LegalProfileFields;
  readonly jurisdiction: {
    readonly bundesland: BundeslandCode | null;
    readonly dataProtectionAct: string | null;
    readonly publicBodyLegalBasisSection: string | null;
    readonly accessibilityAct: string | null;
  };
  readonly authorities: ResolvedSupervisoryAuthorities;
  readonly obligations: {
    readonly activeCapabilities: readonly LegalDocumentCapabilityClause[];
    readonly requiresMstvEditorialLead: boolean;
    readonly requiresBfsgDisclosure: boolean;
    readonly requiresExternalMapDisclosure: boolean;
    readonly consentConfig: DerivedConsentConfig;
  };
  readonly runtime: {
    readonly auditRetentionDays: number;
    readonly bookingRetentionDays: number;
    readonly sessionDuration: LegalSessionDuration;
    readonly infrastructure: LegalHostingDisclosure | null;
  };
}

const DEFAULT_SESSION_DAYS = 7;
const DEFAULT_SESSION_SECONDS = SECONDS_PER_DAY * DEFAULT_SESSION_DAYS;

export function resolveSessionDuration(seconds: number | undefined): LegalSessionDuration {
  const effective = seconds !== undefined && seconds > 0 ? seconds : DEFAULT_SESSION_SECONDS;
  if (effective % SECONDS_PER_DAY === 0) {
    return { unit: 'day', count: effective / SECONDS_PER_DAY };
  }
  return { unit: 'hour', count: Math.max(1, Math.round(effective / SECONDS_PER_HOUR)) };
}

/** Builds the frozen, locale-agnostic legal context used across previews, platform routes, and releases. */
export function buildLegalDocumentContext(
  profile: LegalProfileFields,
  evaluation: WebsiteLegalEvaluation,
  options: LegalDocumentRuntimeOptions,
): LegalDocumentContext {
  const land = getBundeslandAuthority(evaluation.jurisdiction.bundesland);

  return {
    profile,
    jurisdiction: {
      bundesland: land.code,
      dataProtectionAct: land.dataProtectionAct,
      publicBodyLegalBasisSection: land.publicBodyLegalBasisSection,
      accessibilityAct: land.accessibilityAct,
    },
    authorities: evaluation.authorities,
    obligations: {
      activeCapabilities: evaluation.activeCapabilities.map((item) => ({
        capability: item.capability,
        thirdCountryTransferKind: item.rule.thirdCountryTransferKind,
        pagePaths: item.pagePaths,
      })),
      requiresMstvEditorialLead: evaluation.requiresMstvEditorialLead,
      requiresBfsgDisclosure: evaluation.requiresBfsgDisclosure,
      requiresExternalMapDisclosure: evaluation.requiresExternalMapDisclosure,
      consentConfig: evaluation.consentConfig,
    },
    runtime: {
      auditRetentionDays: options.auditRetentionDays,
      bookingRetentionDays: options.bookingRetentionDays,
      sessionDuration: resolveSessionDuration(options.sessionExpiresInSeconds),
      infrastructure: options.infrastructure ?? null,
    },
  };
}
