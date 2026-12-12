import { describe, expect, it } from 'vitest';

import { serverEnvSchema } from '@lib/config/env-schema';
import { publicEnvSchema } from '@lib/config/public-env-schema';

/** Authentication and rate limiting are on by default and then need their own settings; these tests are about the rest. */
const AUTH_DISABLED = { AUTH_ENABLED: 'false' } as const;
const RATE_LIMIT_DISABLED = { RATE_LIMIT_ENABLED: 'false' } as const;
/** Storage cannot be switched off, so every valid configuration carries it. */
const STORAGE = {
  STORAGE_S3_ENDPOINT: 'https://s3.example.org',
  STORAGE_S3_ACCESS_KEY_ID: 'id',
  STORAGE_S3_SECRET_ACCESS_KEY: 'secret',
  STORAGE_S3_PRIVATE_BUCKET: 'civo-private',
} as const;

const PRODUCTION_LEGAL = {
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
} as const;

describe('serverEnvSchema', () => {
  it('applies expected defaults when optional fields are omitted', () => {
    const result = serverEnvSchema.safeParse({
      ...AUTH_DISABLED,
      ...RATE_LIMIT_DISABLED,
      ...STORAGE,
      DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({
        DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
        NODE_ENV: 'development',
        DATABASE_POOL_SIZE: 10,
        DATABASE_POOL_TIMEOUT_SECONDS: 10,
        DATABASE_STATEMENT_TIMEOUT_SECONDS: 30,
        LOG_LEVEL: 'info',
        AUTH_ENABLED: false,
        MAIL_PROVIDER: 'none',
        MAIL_SMTP_SECURE: false,
      });
    }
  });

  it('requires the auth secret and database when auth is enabled (the default)', () => {
    const result = serverEnvSchema.safeParse({
      DATABASE_URL: 'postgres://localhost/db',
    });
    expect(result.success).toBe(false);
  });

  it.each([
    ['true', true],
    ['false', false],
  ])('reads the flag MAIL_SMTP_SECURE=%s as %s', (raw, expected) => {
    const result = serverEnvSchema.safeParse({
      ...AUTH_DISABLED,
      ...RATE_LIMIT_DISABLED,
      ...STORAGE,
      DATABASE_URL: 'postgres://localhost/db',
      MAIL_SMTP_SECURE: raw,
    });
    expect(result.success && result.data.MAIL_SMTP_SECURE).toBe(expected);
  });

  it('fails if the required DATABASE_URL is missing', () => {
    const result = serverEnvSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it('fails if DATABASE_URL is not a valid URL', () => {
    const result = serverEnvSchema.safeParse({
      DATABASE_URL: 'not-a-url',
    });
    expect(result.success).toBe(false);
  });

  it('coerces string values to integers for pool configurations', () => {
    const result = serverEnvSchema.safeParse({
      ...AUTH_DISABLED,
      ...RATE_LIMIT_DISABLED,
      ...STORAGE,
      DATABASE_URL: 'postgres://localhost/db',
      DATABASE_POOL_SIZE: '15',
      DATABASE_POOL_TIMEOUT_SECONDS: '5',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.DATABASE_POOL_SIZE).toBe(15);
      expect(result.data.DATABASE_POOL_TIMEOUT_SECONDS).toBe(5);
    }
  });

  it.each([
    ['0', 'zero'],
    ['-5', 'negative'],
    ['1.5', 'float'],
    ['abc', 'not a number'],
  ])('rejects invalid pool size: %s (%s)', (invalidSize) => {
    const result = serverEnvSchema.safeParse({
      DATABASE_URL: 'postgres://localhost/db',
      DATABASE_POOL_SIZE: invalidSize,
    });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid NODE_ENV', () => {
    const result = serverEnvSchema.safeParse({
      DATABASE_URL: 'postgres://localhost/db',
      NODE_ENV: 'staging', // only dev, test, prod are allowed
    });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid LOG_LEVEL', () => {
    const result = serverEnvSchema.safeParse({
      DATABASE_URL: 'postgres://localhost/db',
      LOG_LEVEL: 'trace', // not in the enum
    });
    expect(result.success).toBe(false);
  });
});

describe('publicEnvSchema', () => {
  it('applies the default local URL when omitted', () => {
    const result = publicEnvSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.NEXT_PUBLIC_APP_URL).toBe('http://localhost:3000');
    }
  });

  it('accepts a valid application URL', () => {
    const result = publicEnvSchema.safeParse({
      NEXT_PUBLIC_APP_URL: 'https://production.example.com',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.NEXT_PUBLIC_APP_URL).toBe('https://production.example.com');
    }
  });

  it('rejects an invalid NEXT_PUBLIC_APP_URL', () => {
    const result = publicEnvSchema.safeParse({
      NEXT_PUBLIC_APP_URL: 'not-a-url',
    });
    expect(result.success).toBe(false);
  });
});

describe('publicEnvSchema: telemetry and map privacy flags', () => {
  it('defaults all optional telemetry and external map flags to false', () => {
    const result = publicEnvSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({
        NEXT_PUBLIC_EXTERNAL_MAPS_ALLOWED: false,
        NEXT_PUBLIC_SENTRY_ENABLED: false,
        NEXT_PUBLIC_SENTRY_REPLAY_ENABLED: false,
        NEXT_PUBLIC_POSTHOG_ENABLED: false,
        NEXT_PUBLIC_POSTHOG_AUTOCAPTURE_ENABLED: false,
        NEXT_PUBLIC_CLOUDFLARE_ANALYTICS_ENABLED: false,
      });
    }
  });

  it.each([
    { flag: 'NEXT_PUBLIC_EXTERNAL_MAPS_ALLOWED', deps: {} },
    { flag: 'NEXT_PUBLIC_SENTRY_ENABLED', deps: {} },
    { flag: 'NEXT_PUBLIC_SENTRY_REPLAY_ENABLED', deps: { NEXT_PUBLIC_SENTRY_ENABLED: 'true' } },
    { flag: 'NEXT_PUBLIC_POSTHOG_ENABLED', deps: {} },
    {
      flag: 'NEXT_PUBLIC_POSTHOG_AUTOCAPTURE_ENABLED',
      deps: { NEXT_PUBLIC_POSTHOG_ENABLED: 'true' },
    },
    { flag: 'NEXT_PUBLIC_CLOUDFLARE_ANALYTICS_ENABLED', deps: {} },
  ] as const)('parses $flag boolean flags strictly', ({ flag, deps }) => {
    expect(publicEnvSchema.safeParse({ ...deps, [flag]: 'true' }).success).toBe(true);
    expect(publicEnvSchema.safeParse({ ...deps, [flag]: 'false' }).success).toBe(true);
    expect(publicEnvSchema.safeParse({ ...deps, [flag]: 'yes' }).success).toBe(false);
  });

  it('rejects replay or autocapture flags when their parent SDK flag is disabled', () => {
    const replayResult = publicEnvSchema.safeParse({
      NEXT_PUBLIC_SENTRY_ENABLED: 'false',
      NEXT_PUBLIC_SENTRY_REPLAY_ENABLED: 'true',
    });
    expect(replayResult.success).toBe(false);
    expect(replayResult.error?.issues[0]?.path).toEqual(['NEXT_PUBLIC_SENTRY_REPLAY_ENABLED']);

    const autocaptureResult = publicEnvSchema.safeParse({
      NEXT_PUBLIC_POSTHOG_ENABLED: 'false',
      NEXT_PUBLIC_POSTHOG_AUTOCAPTURE_ENABLED: 'true',
    });
    expect(autocaptureResult.success).toBe(false);
    expect(autocaptureResult.error?.issues[0]?.path).toEqual([
      'NEXT_PUBLIC_POSTHOG_AUTOCAPTURE_ENABLED',
    ]);
  });
});

describe('publicEnvSchema: map configuration', () => {
  it('works without a Mapbox token and defaults the style', () => {
    const result = publicEnvSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN).toBeUndefined();
      expect(result.data.NEXT_PUBLIC_MAPBOX_STYLE_URL).toBe('mapbox://styles/mapbox/light-v11');
    }
  });

  it('accepts a public token and refuses a secret one', () => {
    expect(publicEnvSchema.safeParse({ NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN: 'pk.abc' }).success).toBe(
      true,
    );
    expect(publicEnvSchema.safeParse({ NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN: 'sk.abc' }).success).toBe(
      false,
    );
  });

  it('only accepts Mapbox-hosted style URLs', () => {
    expect(
      publicEnvSchema.safeParse({ NEXT_PUBLIC_MAPBOX_STYLE_URL: 'mapbox://styles/acme/city-dark' })
        .success,
    ).toBe(true);
    expect(
      publicEnvSchema.safeParse({ NEXT_PUBLIC_MAPBOX_STYLE_URL: 'https://evil.example/style.json' })
        .success,
    ).toBe(false);
  });
});

describe('serverEnvSchema: authentication modes', () => {
  const DATABASE = { DATABASE_URL: 'postgres://localhost/db' } as const;
  const AUTH_SECRETS = {
    AUTH_SECRET: 'x'.repeat(40),
    AUTH_DATABASE_URL: 'postgres://localhost/auth',
  } as const;
  const PRODUCTION_SERVICES = {
    RATE_LIMIT_CLIENT_ADDRESS_SOURCE: 'vercel',
    UPSTASH_REDIS_REST_URL: 'https://eu1-example.upstash.io',
    UPSTASH_REDIS_REST_TOKEN: 'token',
    RATE_LIMIT_SECRET: 'r'.repeat(32),
    ...STORAGE,
    ...PRODUCTION_LEGAL,
  } as const;
  const PRODUCTION_MAIL = {
    MAIL_PROVIDER: 'resend',
    MAIL_API_KEY: 're_key',
    MAIL_FROM: 'noreply@example.com',
  } as const;

  it('needs no authentication secrets in development with auth disabled', () => {
    expect(
      serverEnvSchema.safeParse({
        ...DATABASE,
        ...AUTH_DISABLED,
        ...RATE_LIMIT_DISABLED,
        ...STORAGE,
      }).success,
    ).toBe(true);
  });

  it('still requires the database when auth is disabled', () => {
    const result = serverEnvSchema.safeParse({
      ...AUTH_DISABLED,
      ...RATE_LIMIT_DISABLED,
      ...STORAGE,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['DATABASE_URL']);
  });

  it('names exactly the authentication settings that are missing when auth is enabled', () => {
    const result = serverEnvSchema.safeParse({
      ...DATABASE,
      ...RATE_LIMIT_DISABLED,
      ...STORAGE,
      AUTH_ENABLED: 'true',
    });
    expect(result.error?.issues.map((issue) => issue.path.join('.')).sort()).toEqual([
      'AUTH_DATABASE_URL',
      'AUTH_SECRET',
    ]);
  });

  it('accepts development with auth enabled and its secrets', () => {
    expect(
      serverEnvSchema.safeParse({
        ...DATABASE,
        ...AUTH_SECRETS,
        ...RATE_LIMIT_DISABLED,
        ...STORAGE,
      }).success,
    ).toBe(true);
  });

  it('refuses a production start with auth disabled', () => {
    const result = serverEnvSchema.safeParse({
      ...DATABASE,
      ...AUTH_DISABLED,
      ...PRODUCTION_MAIL,
      ...PRODUCTION_SERVICES,
      NODE_ENV: 'production',
    });
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['AUTH_ENABLED']);
  });

  it('refuses a production start without a mail provider', () => {
    const result = serverEnvSchema.safeParse({
      ...DATABASE,
      ...AUTH_SECRETS,
      ...PRODUCTION_SERVICES,
      NODE_ENV: 'production',
    });
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['MAIL_PROVIDER']);
  });

  it('refuses a production start without a rate-limit store', () => {
    const result = serverEnvSchema.safeParse({
      ...DATABASE,
      ...AUTH_SECRETS,
      ...PRODUCTION_MAIL,
      ...STORAGE,
      ...PRODUCTION_LEGAL,
      RATE_LIMIT_CLIENT_ADDRESS_SOURCE: 'vercel',
      NODE_ENV: 'production',
    });
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual([
      'UPSTASH_REDIS_REST_URL',
      'UPSTASH_REDIS_REST_TOKEN',
    ]);
  });

  it('refuses a production start with the rate limiter switched off', () => {
    const result = serverEnvSchema.safeParse({
      ...DATABASE,
      ...AUTH_SECRETS,
      ...PRODUCTION_MAIL,
      ...STORAGE,
      ...PRODUCTION_LEGAL,
      RATE_LIMIT_ENABLED: 'false',
      NODE_ENV: 'production',
    });
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual([
      'RATE_LIMIT_ENABLED',
    ]);
  });

  it('refuses a start without storage, in any environment: it cannot be switched off', () => {
    const result = serverEnvSchema.safeParse({
      ...DATABASE,
      ...AUTH_DISABLED,
      ...RATE_LIMIT_DISABLED,
    });
    expect(result.error?.issues.map((issue) => issue.path.join('.')).sort()).toEqual([
      'STORAGE_S3_ACCESS_KEY_ID',
      'STORAGE_S3_ENDPOINT',
      'STORAGE_S3_SECRET_ACCESS_KEY',
    ]);
  });

  it('refuses a production start that sends a bearer token over plain http', () => {
    const issuePaths = (overrides: Record<string, string>) =>
      serverEnvSchema
        .safeParse({
          ...DATABASE,
          ...AUTH_SECRETS,
          ...PRODUCTION_MAIL,
          ...PRODUCTION_SERVICES,
          NODE_ENV: 'production',
          ...overrides,
        })
        .error?.issues.map((issue) => issue.path.join('.'));

    expect(issuePaths({ UPSTASH_REDIS_REST_URL: 'http://eu1-example.upstash.io' })).toEqual([
      'UPSTASH_REDIS_REST_URL',
    ]);
    expect(issuePaths({ MAIL_API_URL: 'http://api.resend.com/emails' })).toEqual(['MAIL_API_URL']);
    expect(issuePaths({ LEGAL_OPERATOR_WEBSITE_URL: 'http://stadt.example.de' })).toEqual([
      'LEGAL_OPERATOR_WEBSITE_URL',
    ]);
    expect(issuePaths({ LEGAL_OPERATOR_A11Y_URL: 'http://stadt.example.de/barriere' })).toEqual([
      'LEGAL_OPERATOR_A11Y_URL',
    ]);
  });

  it('accepts a fully configured production start (and optional https operator URLs)', () => {
    const result = serverEnvSchema.safeParse({
      ...DATABASE,
      ...AUTH_SECRETS,
      ...PRODUCTION_MAIL,
      ...PRODUCTION_SERVICES,
      LEGAL_OPERATOR_WEBSITE_URL: 'https://stadt.example.de',
      LEGAL_OPERATOR_A11Y_URL: 'https://stadt.example.de/barriere',
      NODE_ENV: 'production',
    });
    expect(result.success).toBe(true);
  });

  it('refuses a production start when any legal infrastructure disclosure is missing', () => {
    const { LEGAL_HOSTING_PROVIDER: _, ...withoutHosting } = PRODUCTION_SERVICES;
    const result = serverEnvSchema.safeParse({
      ...DATABASE,
      ...AUTH_SECRETS,
      ...PRODUCTION_MAIL,
      ...withoutHosting,
      NODE_ENV: 'production',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual([
      'LEGAL_HOSTING_PROVIDER',
    ]);
  });
});

describe('serverEnvSchema: mail', () => {
  const BASE = {
    DATABASE_URL: 'postgres://localhost/db',
    AUTH_ENABLED: 'false',
    RATE_LIMIT_ENABLED: 'false',
    ...STORAGE,
  } as const;
  const paths = (input: Record<string, string>) =>
    serverEnvSchema
      .safeParse({ ...BASE, ...input })
      .error?.issues.map((issue) => issue.path.join('.'))
      .sort();

  it('sends nothing by default', () => {
    const result = serverEnvSchema.safeParse(BASE);
    expect(result.success && result.data.MAIL_PROVIDER).toBe('none');
  });

  it('needs a sender, and a host, for smtp', () => {
    expect(paths({ MAIL_PROVIDER: 'smtp' })).toEqual(['MAIL_FROM', 'MAIL_SMTP_HOST']);
    expect(
      serverEnvSchema.safeParse({
        ...BASE,
        MAIL_PROVIDER: 'smtp',
        MAIL_SMTP_HOST: 'localhost',
        MAIL_FROM: 'Civo <no-reply@example.org>',
      }).success,
    ).toBe(true);
  });

  it('refuses resend outside production, where mail would reach real people', () => {
    expect(
      paths({ MAIL_PROVIDER: 'resend', MAIL_API_KEY: 're_key', MAIL_FROM: 'a@example.org' }),
    ).toEqual(['MAIL_PROVIDER']);
  });

  it('needs the API key and sender for resend in production', () => {
    expect(
      paths({ NODE_ENV: 'production', AUTH_ENABLED: 'true', MAIL_PROVIDER: 'resend' }),
    ).toEqual(expect.arrayContaining(['MAIL_API_KEY', 'MAIL_FROM']));
  });

  it('refuses a production start with mail switched off', () => {
    expect(paths({ NODE_ENV: 'production', MAIL_PROVIDER: 'none' })).toEqual(
      expect.arrayContaining(['MAIL_PROVIDER']),
    );
  });

  it('accepts smtp in production', () => {
    expect(
      paths({
        NODE_ENV: 'production',
        AUTH_ENABLED: 'true',
        AUTH_SECRET: 'x'.repeat(40),
        AUTH_DATABASE_URL: 'postgres://localhost/auth',
        MAIL_PROVIDER: 'smtp',
        MAIL_SMTP_HOST: 'smtp.example.org',
        MAIL_SMTP_USER: 'mailer',
        MAIL_SMTP_PASSWORD: 'secret',
        MAIL_FROM: 'a@b.c',
        RATE_LIMIT_ENABLED: 'true',
        RATE_LIMIT_CLIENT_ADDRESS_SOURCE: 'vercel',
        ...STORAGE,
        ...PRODUCTION_LEGAL,
        UPSTASH_REDIS_REST_URL: 'https://eu1-example.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'token',
      }),
    ).toBeUndefined();
  });

  it.each([
    ['MAIL_API_KEY', 'smtp'],
    ['MAIL_API_KEY', 'none'],
    ['MAIL_SMTP_HOST', 'none'],
    ['MAIL_SMTP_USER', 'none'],
    ['MAIL_SMTP_PASSWORD', 'none'],
  ] as const)('refuses %s while MAIL_PROVIDER is "%s"', (name, provider) => {
    const base: Record<string, string> =
      provider === 'smtp' ? { MAIL_SMTP_HOST: 'h', MAIL_FROM: 'a@b.c' } : {};

    expect(paths({ ...base, MAIL_PROVIDER: provider, [name]: 'x' })).toEqual([name]);
  });

  it('refuses smtp settings under resend', () => {
    expect(
      paths({
        NODE_ENV: 'production',
        AUTH_ENABLED: 'true',
        MAIL_PROVIDER: 'resend',
        MAIL_API_KEY: 're_key',
        MAIL_FROM: 'a@b.c',
        MAIL_SMTP_HOST: 'h',
      }),
    ).toEqual(expect.arrayContaining(['MAIL_SMTP_HOST']));
  });

  it('needs the smtp user and password together', () => {
    const smtp = { MAIL_PROVIDER: 'smtp', MAIL_SMTP_HOST: 'h', MAIL_FROM: 'a@b.c' } as const;
    expect(paths({ ...smtp, MAIL_SMTP_USER: 'mailer' })).toEqual(['MAIL_SMTP_PASSWORD']);
    expect(paths({ ...smtp, MAIL_SMTP_PASSWORD: 'secret' })).toEqual(['MAIL_SMTP_USER']);
  });
});

describe('serverEnvSchema: platform administrators', () => {
  const BASE = {
    DATABASE_URL: 'postgres://localhost/db',
    AUTH_ENABLED: 'false',
    RATE_LIMIT_ENABLED: 'false',
    ...STORAGE,
  } as const;
  const admins = (value: string | undefined) =>
    serverEnvSchema.safeParse({ ...BASE, AUTH_PLATFORM_ADMIN_EMAILS: value });

  it('lists none by default', () => {
    const result = serverEnvSchema.safeParse(BASE);

    expect(result.success && result.data.AUTH_PLATFORM_ADMIN_EMAILS).toEqual([]);
  });

  it('reads a comma-separated list, trimmed and lower-cased', () => {
    const result = admins(' Admin@Example.org , ops@example.org ,, ');

    expect(result.success && result.data.AUTH_PLATFORM_ADMIN_EMAILS).toEqual([
      'admin@example.org',
      'ops@example.org',
    ]);
  });

  it('rejects an entry that is not an e-mail address instead of granting nobody anything', () => {
    const result = admins('admin@example.org, not-an-email');

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path[0]).toBe('AUTH_PLATFORM_ADMIN_EMAILS');
  });
});
