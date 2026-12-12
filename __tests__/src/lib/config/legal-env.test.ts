import { describe, expect, it } from 'vitest';

import { legalEnvSchema } from '@lib/config/legal-env-schema';
import {
  resolveLegalInfrastructure,
  resolveLegalPlatformOperator,
} from '@lib/config/legal-settings';

function fullInfraEnv(
  overrides: Partial<Parameters<typeof resolveLegalInfrastructure>[0]> = {},
): Parameters<typeof resolveLegalInfrastructure>[0] {
  return {
    LEGAL_OPERATOR_NAME: 'Civo Platform',
    LEGAL_OPERATOR_LEGAL_FORM: '',
    LEGAL_OPERATOR_ENTITY_KIND: 'private_organization',
    LEGAL_OPERATOR_COUNTRY: 'DE',
    LEGAL_OPERATOR_BUNDESLAND: 'DE-BY',
    LEGAL_OPERATOR_STREET: '',
    LEGAL_OPERATOR_POSTAL_CODE: '',
    LEGAL_OPERATOR_CITY: '',
    LEGAL_OPERATOR_REPRESENTATIVES: '',
    LEGAL_OPERATOR_EMAIL: '',
    LEGAL_OPERATOR_PHONE: '',
    LEGAL_HOSTING_PROVIDER: 'Hetzner Online GmbH',
    LEGAL_HOSTING_REGION: 'fsn1',
    LEGAL_HOSTING_COUNTRY: 'DE',
    LEGAL_HOSTING_SAFEGUARDS: 'Art. 28 GDPR AVV',
    LEGAL_CDN_PROVIDER: 'Cloudflare',
    LEGAL_CDN_REGION: 'EU',
    LEGAL_CDN_SAFEGUARDS: 'DPF & SCC',
    LEGAL_DATABASE_PROVIDER: 'Neon Postgres',
    LEGAL_DATABASE_REGION: 'eu-central-1',
    LEGAL_STORAGE_PROVIDER: 'Neon S3',
    LEGAL_STORAGE_REGION: 'eu-central-1',
    LEGAL_REDIS_PROVIDER: 'Upstash Redis',
    LEGAL_REDIS_REGION: 'eu-central-1',
    LEGAL_MAIL_PROVIDER_NAME: 'Resend',
    LEGAL_MAIL_REGION: 'eu-west-1',
    ...overrides,
  };
}

describe('legalEnvSchema & explicit legal settings resolution', () => {
  it('accepts empty defaults and rejects malformed operator emails or non-http URLs', () => {
    const okResult = legalEnvSchema.safeParse({});
    expect(okResult.success).toBe(true);

    const invalid = legalEnvSchema.safeParse({
      LEGAL_OPERATOR_EMAIL: 'not-an-email',
      LEGAL_OPERATOR_DPO_EMAIL: 'bad-dpo',
      LEGAL_OPERATOR_A11Y_EMAIL: 'bad-a11y',
      LEGAL_OPERATOR_WEBSITE_URL: 'ftp://example.com',
      LEGAL_OPERATOR_A11Y_URL: 'not a url',
    });
    expect(invalid.success).toBe(false);
    expect(invalid.error?.issues.map((issue) => issue.path[0])).toEqual([
      'LEGAL_OPERATOR_EMAIL',
      'LEGAL_OPERATOR_DPO_EMAIL',
      'LEGAL_OPERATOR_A11Y_EMAIL',
      'LEGAL_OPERATOR_WEBSITE_URL',
      'LEGAL_OPERATOR_A11Y_URL',
    ]);

    const validUrls = legalEnvSchema.safeParse({
      LEGAL_OPERATOR_EMAIL: 'legal@example.org',
      LEGAL_OPERATOR_DPO_EMAIL: 'dpo@example.org',
      LEGAL_OPERATOR_A11Y_EMAIL: 'a11y@example.org',
      LEGAL_OPERATOR_WEBSITE_URL: 'http://localhost:3000',
      LEGAL_OPERATOR_A11Y_URL: 'https://example.org/barriere-melden',
    });
    expect(validUrls.success).toBe(true);
  });

  it('returns null when any infrastructure variable is unset and never guesses providers', () => {
    expect(
      resolveLegalInfrastructure(fullInfraEnv({ LEGAL_HOSTING_PROVIDER: undefined })),
    ).toBeNull();
    expect(resolveLegalInfrastructure(fullInfraEnv({ LEGAL_HOSTING_REGION: '' }))).toBeNull();
    expect(resolveLegalInfrastructure(fullInfraEnv({ LEGAL_HOSTING_COUNTRY: '' }))).toBeNull();
    expect(
      resolveLegalInfrastructure(fullInfraEnv({ LEGAL_HOSTING_SAFEGUARDS: undefined })),
    ).toBeNull();
    expect(resolveLegalInfrastructure(fullInfraEnv({ LEGAL_CDN_PROVIDER: undefined }))).toBeNull();
    expect(resolveLegalInfrastructure(fullInfraEnv({ LEGAL_CDN_REGION: undefined }))).toBeNull();
    expect(
      resolveLegalInfrastructure(fullInfraEnv({ LEGAL_CDN_SAFEGUARDS: undefined })),
    ).toBeNull();
    expect(
      resolveLegalInfrastructure(fullInfraEnv({ LEGAL_DATABASE_PROVIDER: undefined })),
    ).toBeNull();
    expect(
      resolveLegalInfrastructure(fullInfraEnv({ LEGAL_DATABASE_REGION: undefined })),
    ).toBeNull();
    expect(
      resolveLegalInfrastructure(fullInfraEnv({ LEGAL_STORAGE_PROVIDER: undefined })),
    ).toBeNull();
    expect(
      resolveLegalInfrastructure(fullInfraEnv({ LEGAL_STORAGE_REGION: undefined })),
    ).toBeNull();
    expect(
      resolveLegalInfrastructure(fullInfraEnv({ LEGAL_REDIS_PROVIDER: undefined })),
    ).toBeNull();
    expect(resolveLegalInfrastructure(fullInfraEnv({ LEGAL_REDIS_REGION: undefined }))).toBeNull();
    expect(
      resolveLegalInfrastructure(fullInfraEnv({ LEGAL_MAIL_PROVIDER_NAME: undefined })),
    ).toBeNull();
    expect(resolveLegalInfrastructure(fullInfraEnv({ LEGAL_MAIL_REGION: undefined }))).toBeNull();

    const explicit = resolveLegalInfrastructure(fullInfraEnv());
    expect(explicit).toEqual({
      hostingProvider: 'Hetzner Online GmbH',
      hostingRegion: 'fsn1',
      hostingCountry: 'DE',
      hostingSafeguards: 'Art. 28 GDPR AVV',
      cdnProvider: 'Cloudflare',
      cdnRegion: 'EU',
      cdnSafeguards: 'DPF & SCC',
      databaseProvider: 'Neon Postgres',
      databaseRegion: 'eu-central-1',
      storageProvider: 'Neon S3',
      storageRegion: 'eu-central-1',
      redisProvider: 'Upstash Redis',
      redisRegion: 'eu-central-1',
      mailProviderName: 'Resend',
      mailRegion: 'eu-west-1',
    });
  });

  it('resolves platform operator identity and optional nullables', () => {
    const emptyOperator = resolveLegalPlatformOperator(fullInfraEnv());
    expect(emptyOperator.name).toBe('Civo Platform');
    expect(emptyOperator.websiteUrl).toBeNull();
    expect(emptyOperator.registerCourt).toBeNull();
    expect(emptyOperator.dpoName).toBeNull();

    const filledOperator = resolveLegalPlatformOperator(
      fullInfraEnv({
        LEGAL_OPERATOR_WEBSITE_URL: 'https://civo.example.de',
        LEGAL_OPERATOR_REGISTER_COURT: 'Amtsgericht Würzburg',
        LEGAL_OPERATOR_REGISTER_NUMBER: 'HRB 12345',
        LEGAL_OPERATOR_VAT_ID: 'DE123456789',
        LEGAL_OPERATOR_DPO_NAME: 'Dr. Datenschützer',
        LEGAL_OPERATOR_DPO_EMAIL: 'dpo@civo.example.de',
        LEGAL_OPERATOR_DPO_PHONE: '+49 931 123',
        LEGAL_OPERATOR_DPO_ADDRESS: 'Domstr. 1',
        LEGAL_OPERATOR_CONTENT_RESPONSIBLE: 'Max Mustermann',
        LEGAL_OPERATOR_CONTENT_ADDRESS: 'Domstr. 1',
        LEGAL_OPERATOR_A11Y_EMAIL: 'a11y@civo.example.de',
        LEGAL_OPERATOR_A11Y_URL: 'https://civo.example.de/barriere',
      }),
    );
    expect(filledOperator.websiteUrl).toBe('https://civo.example.de');
    expect(filledOperator.registerCourt).toBe('Amtsgericht Würzburg');
    expect(filledOperator.dpoEmail).toBe('dpo@civo.example.de');
    expect(filledOperator.accessibilityFeedbackUrl).toBe('https://civo.example.de/barriere');
  });
});
