import type { TenantId } from '@modules/auth';

import type { RateLimiter } from '@lib/rate-limit';

import type {
  BundeslandCode,
  JurisdictionCountry,
  LegalEntityKind,
} from '../domain/models/jurisdiction';
import type { LegalHostingDisclosure } from '../domain/models/legal-document-context';
import type { LegalAccess } from '../domain/ports/legal-access.port';
import type { LegalAuditLog } from '../domain/ports/legal-audit-log.port';
import type { LegalProfileRepository } from '../domain/ports/legal-profile.repository';
import type { WebsitePageLegalSource } from '../domain/ports/website-page-legal-source.port';

export interface LegalRuntimeSettings {
  readonly externalMapsAllowed: boolean;
  readonly analyticsEnabled?: boolean | undefined;
  readonly analyticsProvider?: string | null | undefined;
  readonly sessionReplayEnabled?: boolean | undefined;
  readonly auditRetentionDays: number;
  readonly bookingRetentionDays: number;
  readonly sessionExpiresInSeconds?: number | undefined;
  readonly infrastructure?: LegalHostingDisclosure | undefined;
}

export interface PlatformOperatorConfig {
  readonly name: string;
  readonly legalForm: string;
  readonly entityKind: LegalEntityKind;
  readonly country: JurisdictionCountry;
  readonly bundesland: BundeslandCode;
  readonly streetAddress: string;
  readonly postalCode: string;
  readonly city: string;
  readonly representatives: string;
  readonly email: string;
  readonly phone: string;
  readonly websiteUrl: string | null;
  readonly registerCourt: string | null;
  readonly registerNumber: string | null;
  readonly vatId: string | null;
  readonly dpoName: string | null;
  readonly dpoEmail: string | null;
  readonly dpoPhone: string | null;
  readonly dpoAddress: string | null;
  readonly contentResponsibleName: string | null;
  readonly contentResponsibleAddress: string | null;
  readonly accessibilityFeedbackEmail: string | null;
  readonly accessibilityFeedbackUrl: string | null;
}

export interface LegalReadDependencies {
  readonly access: LegalAccess;
  readonly profiles: LegalProfileRepository;
  readonly pageLegal: WebsitePageLegalSource;
  readonly settings: LegalRuntimeSettings;
}

export interface LegalWriteDependencies {
  readonly access: LegalAccess;
  readonly profiles: LegalProfileRepository;
  readonly audit: LegalAuditLog;
  readonly rateLimiter: RateLimiter;
}

export interface LegalProvisionDependencies {
  readonly profiles: LegalProfileRepository;
  readonly audit: LegalAuditLog;
}

export interface LegalSnapshotDependencies {
  readonly profiles: LegalProfileRepository;
  readonly pageLegal: WebsitePageLegalSource;
  readonly settings: LegalRuntimeSettings;
}

export interface PlatformLegalDependencies {
  readonly platformTenantId: TenantId;
  readonly settings: LegalRuntimeSettings;
  readonly platformOperator?: PlatformOperatorConfig;
}
