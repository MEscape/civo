import { describe, expect, it } from 'vitest';

import {
  CONSENT_MAX_AGE_DAYS,
  CONSENT_MAX_AGE_MS,
  CONSENT_SCHEMA_VERSION,
  CONSENT_STORAGE_KEY,
  DEFAULT_CONSENT_CATEGORIES,
  allowsOptionalAnalyticsOnRoute,
  allowsSessionReplayOnRoute,
  buildConsentRecord,
  canLoadAnalytics,
  canLoadExternalMaps,
  classifyRouteSensitivity,
  createDefaultConsentRecord,
  getConsentStorageKey,
  parseConsentRecord,
  scrubTelemetryPayload,
  scrubUrlForTelemetry,
  serializeConsentRecord,
} from '@lib/privacy';

describe('route sensitivity classification', () => {
  it('classifies platform legal/marketing routes as public_marketing', () => {
    expect(classifyRouteSensitivity('/')).toBe('public_marketing');
    expect(classifyRouteSensitivity('/de')).toBe('public_marketing');
    expect(classifyRouteSensitivity('/en/privacy')).toBe('public_marketing');
    expect(classifyRouteSensitivity('/de/legal-notice')).toBe('public_marketing');
    expect(classifyRouteSensitivity('/accessibility')).toBe('public_marketing');
    expect(classifyRouteSensitivity('/en/cookies#prefs')).toBe('public_marketing');
    expect(classifyRouteSensitivity('/de/cookie-policy')).toBe('public_marketing');
    expect(classifyRouteSensitivity('/en/terms')).toBe('public_marketing');
    expect(allowsOptionalAnalyticsOnRoute('/de/privacy')).toBe(true);
  });

  it('classifies public municipal pages and citizen booking paths strictly', () => {
    expect(classifyRouteSensitivity('/de/s/wuerzburg')).toBe('public_municipal_content');
    expect(classifyRouteSensitivity('/en/s/wuerzburg/rathaus#top')).toBe(
      'public_municipal_content',
    );
    expect(classifyRouteSensitivity('/de/s/wuerzburg?manage=ABC123#booking')).toBe(
      'citizen_booking',
    );
    expect(classifyRouteSensitivity('/de/s/wuerzburg/booking?step=2')).toBe('citizen_booking');
    expect(classifyRouteSensitivity('/EN/S/wuerzburg/Termine?BookingToken=XYZ')).toBe(
      'citizen_booking',
    );
    expect(classifyRouteSensitivity('/de/terminbuchung')).toBe('citizen_booking');
    expect(classifyRouteSensitivity('/de/s/wuerzburg/appointments#confirm')).toBe(
      'citizen_booking',
    );
    expect(allowsOptionalAnalyticsOnRoute('/de/s/wuerzburg')).toBe(false);
    expect(allowsOptionalAnalyticsOnRoute('/de/s/wuerzburg?manage=ABC123')).toBe(false);
  });

  it('classifies auth, protected admin, api, and fallback routes conservatively', () => {
    expect(classifyRouteSensitivity('/de/sign-in')).toBe('auth_account');
    expect(classifyRouteSensitivity('/en/reset-password?token=secret')).toBe('auth_account');
    expect(classifyRouteSensitivity('/de/profile')).toBe('auth_account');
    expect(classifyRouteSensitivity('/de/websites/123')).toBe('protected_admin');
    expect(classifyRouteSensitivity('/en/bookings/123/list')).toBe('protected_admin');
    expect(classifyRouteSensitivity('/api/health')).toBe('api_internal');
    expect(classifyRouteSensitivity('/de/api/auth/session')).toBe('api_internal');
    expect(classifyRouteSensitivity('/trpc/websites.list')).toBe('api_internal');
    expect(classifyRouteSensitivity('/de/unknown-section')).toBe('public_municipal_content');
  });

  it('always disables session replay across all routes', () => {
    expect(allowsSessionReplayOnRoute('/')).toBe(false);
    expect(allowsSessionReplayOnRoute('/de/privacy')).toBe(false);
    expect(allowsSessionReplayOnRoute('/de/s/wuerzburg')).toBe(false);
    expect(allowsSessionReplayOnRoute('/de/websites/123')).toBe(false);
  });
});

describe('consent state, serialization, and runtime gating', () => {
  const timestamp = '2026-11-14T12:00:00.000Z';

  it('builds and serializes conservative defaults, scoped keys, and TTL checks', () => {
    expect(CONSENT_SCHEMA_VERSION).toBe(1);
    expect(CONSENT_STORAGE_KEY).toBe('civo_privacy_consent_v1');
    expect(CONSENT_MAX_AGE_DAYS).toBe(180);
    expect(CONSENT_MAX_AGE_MS).toBeGreaterThan(0);
    expect(getConsentStorageKey()).toBe(CONSENT_STORAGE_KEY);
    expect(getConsentStorageKey('   ')).toBe(CONSENT_STORAGE_KEY);
    expect(getConsentStorageKey('platform')).toBe(CONSENT_STORAGE_KEY);
    expect(getConsentStorageKey(' site:wuerzburg/de ')).toBe(
      'civo_privacy_consent_v1:site:wuerzburg_de',
    );
    expect(DEFAULT_CONSENT_CATEGORIES).toEqual({
      necessary: true,
      analytics: false,
      externalMedia: false,
      telemetryReplay: false,
      marketing: false,
    });

    const initial = createDefaultConsentRecord(timestamp);
    expect(initial).toEqual({
      version: 1,
      updatedAt: timestamp,
      source: 'default',
      categories: DEFAULT_CONSENT_CATEGORIES,
    });

    const accepted = buildConsentRecord(
      { analytics: true, externalMedia: true, telemetryReplay: true, marketing: true },
      'banner_accept_all',
      { updatedAt: timestamp, policyHash: 'abcd1234' },
    );
    const serialized = serializeConsentRecord(accepted);
    expect(parseConsentRecord(serialized)).toEqual(accepted);
    expect(parseConsentRecord(serialized, { expectedPolicyHash: 'abcd1234' })).toEqual(accepted);
    expect(parseConsentRecord(serialized, { expectedPolicyHash: 'different' })).toBeNull();
    expect(parseConsentRecord(serialized, { expectedPolicyHash: '   ' })).toEqual(accepted);

    const noHash = buildConsentRecord(
      { analytics: false, externalMedia: false, telemetryReplay: false, marketing: false },
      'banner_reject_optional',
      { updatedAt: timestamp, policyHash: '   ' },
    );
    expect(noHash.policyHash).toBeUndefined();
    expect(
      parseConsentRecord(serializeConsentRecord(noHash), { expectedPolicyHash: 'abcd1234' }),
    ).toBeNull();
  });

  it('rejects missing, malformed, corrupted, or version-mismatched consent records', () => {
    expect(parseConsentRecord(null)).toBeNull();
    expect(parseConsentRecord(undefined)).toBeNull();
    expect(parseConsentRecord('   ')).toBeNull();
    expect(parseConsentRecord('{invalid-json')).toBeNull();
    expect(parseConsentRecord('[]')).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 99,
          updatedAt: timestamp,
          source: 'preferences_save',
          categories: { necessary: true, analytics: false, externalMedia: false },
        }),
      ),
    ).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 1,
          updatedAt: '',
          source: 'preferences_save',
          categories: { necessary: true, analytics: false, externalMedia: false },
        }),
      ),
    ).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 1,
          updatedAt: timestamp,
          source: 'unknown_source',
          categories: { necessary: true, analytics: false, externalMedia: false },
        }),
      ),
    ).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 1,
          updatedAt: timestamp,
          source: 'preferences_save',
          categories: 'invalid',
        }),
      ),
    ).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 1,
          updatedAt: timestamp,
          source: 'preferences_save',
          categories: { necessary: false, analytics: false, externalMedia: false },
        }),
      ),
    ).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 1,
          updatedAt: timestamp,
          source: 'preferences_save',
          categories: { necessary: true, analytics: 'true', externalMedia: false },
        }),
      ),
    ).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 1,
          updatedAt: timestamp,
          source: 'preferences_save',
          categories: { necessary: true, analytics: false, externalMedia: 1 },
        }),
      ),
    ).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 1,
          updatedAt: timestamp,
          source: 'preferences_save',
          policyHash: '   ',
          categories: { necessary: true, analytics: false, externalMedia: false },
        }),
      ),
    ).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 1,
          updatedAt: timestamp,
          source: 'preferences_save',
          policyHash: 123,
          categories: { necessary: true, analytics: false, externalMedia: false },
        }),
      ),
    ).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 1,
          updatedAt: timestamp,
          source: 'preferences_save',
          categories: {
            necessary: true,
            analytics: false,
            externalMedia: false,
            telemetryReplay: 'yes',
          },
        }),
      ),
    ).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 1,
          updatedAt: timestamp,
          source: 'preferences_save',
          categories: {
            necessary: true,
            analytics: false,
            externalMedia: false,
            marketing: 0,
          },
        }),
      ),
    ).toBeNull();
    expect(
      parseConsentRecord(
        JSON.stringify({
          version: 1,
          updatedAt: 'not-a-valid-date',
          source: 'preferences_save',
          categories: { necessary: true, analytics: false, externalMedia: false },
        }),
      ),
    ).toBeNull();
    const freshSerialized = JSON.stringify({
      version: 1,
      updatedAt: timestamp,
      source: 'preferences_save',
      categories: { necessary: true, analytics: true, externalMedia: false },
    });
    const withinTtlMs = Date.parse(timestamp) + CONSENT_MAX_AGE_MS;
    const expiredMs = Date.parse(timestamp) + CONSENT_MAX_AGE_MS + 1;
    expect(parseConsentRecord(freshSerialized, { nowMs: withinTtlMs })).not.toBeNull();
    expect(parseConsentRecord(freshSerialized, { nowMs: expiredMs })).toBeNull();
  });

  it('enforces dual env-flag AND consent AND route-sensitivity gates', () => {
    const analyticsConsent = buildConsentRecord(
      { analytics: true, externalMedia: false, telemetryReplay: false, marketing: false },
      'preferences_save',
      { updatedAt: timestamp },
    );
    const mapsConsent = buildConsentRecord(
      { analytics: false, externalMedia: true, telemetryReplay: false, marketing: false },
      'preferences_save',
      { updatedAt: timestamp },
    );

    expect(
      canLoadAnalytics({
        consent: analyticsConsent,
        pathname: '/de/privacy',
        enabled: false,
      }),
    ).toBe(false);
    expect(
      canLoadAnalytics({
        consent: null,
        pathname: '/de/privacy',
        enabled: true,
      }),
    ).toBe(false);
    expect(
      canLoadAnalytics({
        consent: mapsConsent,
        pathname: '/de/privacy',
        enabled: true,
      }),
    ).toBe(false);
    expect(
      canLoadAnalytics({
        consent: analyticsConsent,
        pathname: '/de/websites/123',
        enabled: true,
      }),
    ).toBe(false);
    expect(
      canLoadAnalytics({
        consent: analyticsConsent,
        pathname: '/de/privacy',
        enabled: true,
      }),
    ).toBe(true);

    expect(
      canLoadExternalMaps({
        consent: mapsConsent,
        enabled: false,
      }),
    ).toBe(false);
    expect(
      canLoadExternalMaps({
        consent: null,
        enabled: true,
      }),
    ).toBe(false);
    expect(
      canLoadExternalMaps({
        consent: analyticsConsent,
        enabled: true,
      }),
    ).toBe(false);
    expect(
      canLoadExternalMaps({
        consent: mapsConsent,
        enabled: true,
      }),
    ).toBe(true);
  });
});

describe('telemetry scrubbing', () => {
  it('strips fragments and redacts sensitive URL query parameters and emails', () => {
    expect(scrubUrlForTelemetry('/de/websites/123')).toBe('/de/websites/123');
    expect(scrubUrlForTelemetry('/de/privacy#cookies')).toBe('/de/privacy');
    expect(scrubUrlForTelemetry('/de/websites/123?')).toBe('/de/websites/123');
    expect(scrubUrlForTelemetry('/de/reset-password?token=secret-abc&page=2&flag#fragment')).toBe(
      '/de/reset-password?token=[REDACTED]&page=2&flag',
    );
    expect(
      scrubUrlForTelemetry('https://example.org/de/s/stadt?manage=BK-42&contact=user@example.de'),
    ).toBe('https://example.org/de/s/stadt?manage=[REDACTED]&contact=[REDACTED_EMAIL]');
    expect(scrubUrlForTelemetry('/de/search?q=%E0%A4%A&email=citizen@example.de')).toBe(
      '/de/search?q=%E0%A4%A&email=[REDACTED]',
    );
    expect(
      scrubUrlForTelemetry('/de/users/alice%40example.de?booking_code=BK99&access_token=abc'),
    ).toBe('/de/users/[REDACTED_EMAIL]?booking_code=[REDACTED]&access_token=[REDACTED]');
    expect(scrubUrlForTelemetry('/de/users/%E0%A4%A')).toBe('/de/users/%E0%A4%A');
  });

  it('scrubs sensitive keys, bearer tokens, JWTs, emails, errors, cycles, depth limits, bigints, and opaque objects', () => {
    const cyclic: Record<string, unknown> = { ok: 'yes' };
    cyclic['self'] = cyclic;
    expect(scrubTelemetryPayload(cyclic)).toEqual({
      ok: 'yes',
      self: '[Circular]',
    });

    const deep: Record<string, unknown> = {};
    let cursor = deep;
    for (let index = 0; index < 10; index += 1) {
      const next: Record<string, unknown> = {};
      cursor['nested'] = next;
      cursor = next;
    }
    const scrubbedDeep = scrubTelemetryPayload(deep) as Record<string, unknown>;
    expect(JSON.stringify(scrubbedDeep)).toContain('[Truncated]');

    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3OCJ9.signature_abcdef12';
    const err = new Error('Token Bearer topsecret123 failed for alice@example.org');
    const result = scrubTelemetryPayload({
      statusCode: 403,
      enabled: true,
      count: 42n,
      empty: null,
      date: new Date('2026-11-14T00:00:00Z'),
      error: err,
      email: 'citizen@example.de',
      firstName: 'Max',
      authHeader: 'Bearer super-secret-token',
      nested: ['alice@example.org', jwt],
      password: 'plaintext-password',
      apiKey: 'secret-key',
    });

    expect(result).toEqual({
      statusCode: 403,
      enabled: true,
      count: '42',
      empty: null,
      date: '[Opaque]',
      error: {
        name: 'Error',
        message: 'Token Bearer [REDACTED] failed for [REDACTED_EMAIL]',
      },
      email: '[REDACTED]',
      firstName: '[REDACTED]',
      authHeader: 'Bearer [REDACTED]',
      nested: ['[REDACTED_EMAIL]', '[REDACTED_JWT]'],
      password: '[REDACTED]',
      apiKey: '[REDACTED]',
    });
  });
});
