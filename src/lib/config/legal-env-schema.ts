import { z } from 'zod';

import { httpUrl } from './env-primitives';
import { refineEnv } from './env-rules';
import { nonEmpty } from './rate-limit-env-schema';

import type { EnvRule } from './env-rules';

export const LEGAL_OPERATOR_COUNTRIES = ['DE'] as const;
export const LEGAL_OPERATOR_ENTITY_KINDS = ['public_body', 'private_organization'] as const;

export const LEGAL_INFRASTRUCTURE_ENV_KEYS = [
  'LEGAL_HOSTING_PROVIDER',
  'LEGAL_HOSTING_REGION',
  'LEGAL_HOSTING_COUNTRY',
  'LEGAL_HOSTING_SAFEGUARDS',
  'LEGAL_CDN_PROVIDER',
  'LEGAL_CDN_REGION',
  'LEGAL_CDN_SAFEGUARDS',
  'LEGAL_DATABASE_PROVIDER',
  'LEGAL_DATABASE_REGION',
  'LEGAL_STORAGE_PROVIDER',
  'LEGAL_STORAGE_REGION',
  'LEGAL_REDIS_PROVIDER',
  'LEGAL_REDIS_REGION',
  'LEGAL_MAIL_PROVIDER_NAME',
  'LEGAL_MAIL_REGION',
] as const;
export const LEGAL_OPERATOR_BUNDESLAND_CODES = [
  'DE-BW',
  'DE-BY',
  'DE-BE',
  'DE-BB',
  'DE-HB',
  'DE-HH',
  'DE-HE',
  'DE-MV',
  'DE-NI',
  'DE-NW',
  'DE-RP',
  'DE-SL',
  'DE-SN',
  'DE-ST',
  'DE-SH',
  'DE-TH',
] as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const optionalTrimmed = z.string().trim().optional();

const legalEnvObjectSchema = z.object({
  // Hosting & Infrastructure disclosure overrides (dynamically configurable per deployment)
  LEGAL_HOSTING_PROVIDER: optionalTrimmed,
  LEGAL_HOSTING_REGION: optionalTrimmed,
  LEGAL_HOSTING_COUNTRY: optionalTrimmed,
  LEGAL_HOSTING_SAFEGUARDS: optionalTrimmed,

  LEGAL_CDN_PROVIDER: optionalTrimmed,
  LEGAL_CDN_REGION: optionalTrimmed,
  LEGAL_CDN_SAFEGUARDS: optionalTrimmed,

  LEGAL_DATABASE_PROVIDER: optionalTrimmed,
  LEGAL_DATABASE_REGION: optionalTrimmed,

  LEGAL_STORAGE_PROVIDER: optionalTrimmed,
  LEGAL_STORAGE_REGION: optionalTrimmed,

  LEGAL_REDIS_PROVIDER: optionalTrimmed,
  LEGAL_REDIS_REGION: optionalTrimmed,

  LEGAL_MAIL_PROVIDER_NAME: optionalTrimmed,
  LEGAL_MAIL_REGION: optionalTrimmed,

  // Platform operator identity for `/legal-notice`, `/privacy`, `/accessibility`, `/cookie-policy`, `/terms`
  LEGAL_OPERATOR_NAME: z.string().trim().default('Civo Platform'),
  LEGAL_OPERATOR_LEGAL_FORM: z.string().trim().default(''),
  LEGAL_OPERATOR_ENTITY_KIND: z.enum(LEGAL_OPERATOR_ENTITY_KINDS).default('private_organization'),
  LEGAL_OPERATOR_COUNTRY: z.enum(LEGAL_OPERATOR_COUNTRIES).default('DE'),
  LEGAL_OPERATOR_BUNDESLAND: z.enum(LEGAL_OPERATOR_BUNDESLAND_CODES).default('DE-BY'),
  LEGAL_OPERATOR_STREET: z.string().trim().default(''),
  LEGAL_OPERATOR_POSTAL_CODE: z.string().trim().default(''),
  LEGAL_OPERATOR_CITY: z.string().trim().default(''),
  LEGAL_OPERATOR_REPRESENTATIVES: z.string().trim().default(''),
  LEGAL_OPERATOR_EMAIL: z.string().trim().default(''),
  LEGAL_OPERATOR_PHONE: z.string().trim().default(''),
  LEGAL_OPERATOR_WEBSITE_URL: optionalTrimmed,
  LEGAL_OPERATOR_REGISTER_COURT: optionalTrimmed,
  LEGAL_OPERATOR_REGISTER_NUMBER: optionalTrimmed,
  LEGAL_OPERATOR_VAT_ID: optionalTrimmed,
  LEGAL_OPERATOR_DPO_NAME: optionalTrimmed,
  LEGAL_OPERATOR_DPO_EMAIL: optionalTrimmed,
  LEGAL_OPERATOR_DPO_PHONE: optionalTrimmed,
  LEGAL_OPERATOR_DPO_ADDRESS: optionalTrimmed,
  LEGAL_OPERATOR_CONTENT_RESPONSIBLE: optionalTrimmed,
  LEGAL_OPERATOR_CONTENT_ADDRESS: optionalTrimmed,
  LEGAL_OPERATOR_A11Y_EMAIL: optionalTrimmed,
  LEGAL_OPERATOR_A11Y_URL: optionalTrimmed,
});

export type LegalEnv = z.infer<typeof legalEnvObjectSchema>;

function isInvalidOptionalEmail(value: string | undefined): boolean {
  const cleaned = nonEmpty(value);
  return cleaned !== undefined && !EMAIL_PATTERN.test(cleaned);
}

function isInvalidOptionalHttpUrl(value: string | undefined): boolean {
  const cleaned = nonEmpty(value);
  return cleaned !== undefined && !httpUrl.safeParse(cleaned).success;
}

export const legalEnvRules: ReadonlyArray<EnvRule<LegalEnv>> = [
  {
    path: 'LEGAL_OPERATOR_EMAIL',
    violated: (env) => isInvalidOptionalEmail(env.LEGAL_OPERATOR_EMAIL),
    message: 'LEGAL_OPERATOR_EMAIL must be a valid email address when set.',
  },
  {
    path: 'LEGAL_OPERATOR_DPO_EMAIL',
    violated: (env) => isInvalidOptionalEmail(env.LEGAL_OPERATOR_DPO_EMAIL),
    message: 'LEGAL_OPERATOR_DPO_EMAIL must be a valid email address when set.',
  },
  {
    path: 'LEGAL_OPERATOR_A11Y_EMAIL',
    violated: (env) => isInvalidOptionalEmail(env.LEGAL_OPERATOR_A11Y_EMAIL),
    message: 'LEGAL_OPERATOR_A11Y_EMAIL must be a valid email address when set.',
  },
  {
    path: 'LEGAL_OPERATOR_WEBSITE_URL',
    violated: (env) => isInvalidOptionalHttpUrl(env.LEGAL_OPERATOR_WEBSITE_URL),
    message: 'LEGAL_OPERATOR_WEBSITE_URL must be an http:// or https:// URL when set.',
  },
  {
    path: 'LEGAL_OPERATOR_A11Y_URL',
    violated: (env) => isInvalidOptionalHttpUrl(env.LEGAL_OPERATOR_A11Y_URL),
    message: 'LEGAL_OPERATOR_A11Y_URL must be an http:// or https:// URL when set.',
  },
];

export const legalEnvSchema = legalEnvObjectSchema.superRefine(refineEnv(legalEnvRules));
