import { nonEmpty } from './rate-limit-env-schema';

import type {
  LEGAL_INFRASTRUCTURE_ENV_KEYS,
  LEGAL_OPERATOR_BUNDESLAND_CODES,
  LEGAL_OPERATOR_COUNTRIES,
  LEGAL_OPERATOR_ENTITY_KINDS,
  LegalEnv,
} from './legal-env-schema';

export interface LegalInfrastructureSummary {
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

export interface LegalPlatformOperatorSettings {
  readonly name: string;
  readonly legalForm: string;
  readonly entityKind: (typeof LEGAL_OPERATOR_ENTITY_KINDS)[number];
  readonly country: (typeof LEGAL_OPERATOR_COUNTRIES)[number];
  readonly bundesland: (typeof LEGAL_OPERATOR_BUNDESLAND_CODES)[number];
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

type InfraField = keyof LegalInfrastructureSummary;
type InfraEnvKey = (typeof LEGAL_INFRASTRUCTURE_ENV_KEYS)[number];

const INFRASTRUCTURE_FIELDS = [
  ['hostingProvider', 'LEGAL_HOSTING_PROVIDER'],
  ['hostingRegion', 'LEGAL_HOSTING_REGION'],
  ['hostingCountry', 'LEGAL_HOSTING_COUNTRY'],
  ['hostingSafeguards', 'LEGAL_HOSTING_SAFEGUARDS'],
  ['cdnProvider', 'LEGAL_CDN_PROVIDER'],
  ['cdnRegion', 'LEGAL_CDN_REGION'],
  ['cdnSafeguards', 'LEGAL_CDN_SAFEGUARDS'],
  ['databaseProvider', 'LEGAL_DATABASE_PROVIDER'],
  ['databaseRegion', 'LEGAL_DATABASE_REGION'],
  ['storageProvider', 'LEGAL_STORAGE_PROVIDER'],
  ['storageRegion', 'LEGAL_STORAGE_REGION'],
  ['redisProvider', 'LEGAL_REDIS_PROVIDER'],
  ['redisRegion', 'LEGAL_REDIS_REGION'],
  ['mailProviderName', 'LEGAL_MAIL_PROVIDER_NAME'],
  ['mailRegion', 'LEGAL_MAIL_REGION'],
] as const satisfies ReadonlyArray<readonly [InfraField, InfraEnvKey]>;

function toNullable(value: string | undefined): string | null {
  return nonEmpty(value) ?? null;
}

/**
 * Resolves explicit hosting, subprocessor, and server-location metadata from validated environment
 * configuration. Returns `null` when any required `LEGAL_*` infrastructure variable is unset so
 * deployments never publish guessed or stale provider disclosures.
 */
export function resolveLegalInfrastructure(env: LegalEnv): LegalInfrastructureSummary | null {
  const resolved = {} as Record<InfraField, string>;
  for (const [field, key] of INFRASTRUCTURE_FIELDS) {
    const value = nonEmpty(env[key]);
    if (value === undefined) {
      return null;
    }
    resolved[field] = value;
  }
  return resolved;
}

/** Resolves platform operator statutory disclosures from validated environment configuration. */
export function resolveLegalPlatformOperator(env: LegalEnv): LegalPlatformOperatorSettings {
  return {
    name: env.LEGAL_OPERATOR_NAME,
    legalForm: env.LEGAL_OPERATOR_LEGAL_FORM,
    entityKind: env.LEGAL_OPERATOR_ENTITY_KIND,
    country: env.LEGAL_OPERATOR_COUNTRY,
    bundesland: env.LEGAL_OPERATOR_BUNDESLAND,
    streetAddress: env.LEGAL_OPERATOR_STREET,
    postalCode: env.LEGAL_OPERATOR_POSTAL_CODE,
    city: env.LEGAL_OPERATOR_CITY,
    representatives: env.LEGAL_OPERATOR_REPRESENTATIVES,
    email: env.LEGAL_OPERATOR_EMAIL,
    phone: env.LEGAL_OPERATOR_PHONE,
    websiteUrl: toNullable(env.LEGAL_OPERATOR_WEBSITE_URL),
    registerCourt: toNullable(env.LEGAL_OPERATOR_REGISTER_COURT),
    registerNumber: toNullable(env.LEGAL_OPERATOR_REGISTER_NUMBER),
    vatId: toNullable(env.LEGAL_OPERATOR_VAT_ID),
    dpoName: toNullable(env.LEGAL_OPERATOR_DPO_NAME),
    dpoEmail: toNullable(env.LEGAL_OPERATOR_DPO_EMAIL),
    dpoPhone: toNullable(env.LEGAL_OPERATOR_DPO_PHONE),
    dpoAddress: toNullable(env.LEGAL_OPERATOR_DPO_ADDRESS),
    contentResponsibleName: toNullable(env.LEGAL_OPERATOR_CONTENT_RESPONSIBLE),
    contentResponsibleAddress: toNullable(env.LEGAL_OPERATOR_CONTENT_ADDRESS),
    accessibilityFeedbackEmail: toNullable(env.LEGAL_OPERATOR_A11Y_EMAIL),
    accessibilityFeedbackUrl: toNullable(env.LEGAL_OPERATOR_A11Y_URL),
  };
}
