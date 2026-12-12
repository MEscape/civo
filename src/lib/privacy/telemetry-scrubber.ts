import { isPlainObject } from '@lib/utils';

const MAX_SCRUB_DEPTH = 8;

const SENSITIVE_QUERY_KEYS =
  /^(?:token|reset[-_]?token|invite[-_]?token|access[-_]?token|refresh[-_]?token|id[-_]?token|booking[-_]?(?:code|token|ref)|pass(?:word|wd)|manage|code|key|api[-_]?key|secret|auth|signature|sig|email|state|session)$/i;

const SENSITIVE_PAYLOAD_KEYS =
  /pass(?:word|wd|phrase)|token|secret|api[-_]?key|private[-_]?key|authorization|cookie|credit[-_]?card|cvv|e?mail|phone|mobile|address|street|birth|iban|bic|session[-_]?id|ip[-_]?address|client[-_]?ip|booking[-_]?(?:code|token|ref)|(?:first|last|full|customer|citizen)[-_]?name/i;

const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

function scrubStringValue(value: string): string {
  return value
    .replaceAll(BEARER_PATTERN, 'Bearer [REDACTED]')
    .replaceAll(JWT_PATTERN, '[REDACTED_JWT]')
    .replaceAll(EMAIL_PATTERN, '[REDACTED_EMAIL]');
}

function scrubQueryPairs(rawQuery: string): string {
  if (rawQuery === '') {
    return '';
  }
  const scrubbedPairs = rawQuery.split('&').map((pair) => {
    const eqIndex = pair.indexOf('=');
    const key = eqIndex === -1 ? pair : pair.slice(0, eqIndex);
    if (SENSITIVE_QUERY_KEYS.test(decodeQuerySegment(key))) {
      return `${key}=[REDACTED]`;
    }
    if (eqIndex === -1) {
      return key;
    }
    const val = pair.slice(eqIndex + 1);
    return `${key}=${scrubStringValue(decodeQuerySegment(val))}`;
  });
  return `?${scrubbedPairs.join('&')}`;
}

function decodeQuerySegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function scrubUrlPath(rawPath: string): string {
  return scrubStringValue(decodeQuerySegment(rawPath));
}

/**
 * Strips URL hash fragments and redacts sensitive query parameter values (`token`, `manage`,
 * `email`, `code`, etc.) before URLs leave the browser or server for diagnostics (`@keep` prepared telemetry sanitizer).
 */
export function scrubUrlForTelemetry(rawUrl: string): string {
  const hashIndex = rawUrl.indexOf('#');
  const withoutHash = hashIndex === -1 ? rawUrl : rawUrl.slice(0, hashIndex);
  const queryIndex = withoutHash.indexOf('?');
  if (queryIndex === -1) {
    return scrubUrlPath(withoutHash);
  }
  const basePath = scrubUrlPath(withoutHash.slice(0, queryIndex));
  const rawQuery = withoutHash.slice(queryIndex + 1);
  return `${basePath}${scrubQueryPairs(rawQuery)}`;
}

function scrubObjectValue(value: object, ancestors: readonly object[]): unknown {
  if (ancestors.includes(value)) {
    return '[Circular]';
  }
  if (ancestors.length >= MAX_SCRUB_DEPTH) {
    return '[Truncated]';
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item, [...ancestors, value]));
  }
  if (value instanceof Error) {
    return {
      name: scrubStringValue(value.name),
      message: scrubStringValue(value.message),
    };
  }
  if (!isPlainObject(value)) {
    return '[Opaque]';
  }

  const scrubbed: Record<string, unknown> = {};
  for (const [key, entryValue] of Object.entries(value)) {
    scrubbed[key] = SENSITIVE_PAYLOAD_KEYS.test(key)
      ? '[REDACTED]'
      : scrubValue(entryValue, [...ancestors, value]);
  }
  return scrubbed;
}

function scrubValue(value: unknown, ancestors: readonly object[]): unknown {
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (typeof value === 'string') {
    return scrubStringValue(value);
  }
  return value === null || typeof value !== 'object' ? value : scrubObjectValue(value, ancestors);
}

/**
 * Deeply redacts credentials, contact/PII fields, Bearer tokens, JWTs, and emails from arbitrary
 * diagnostic objects with cycle and depth bounds (`@keep` prepared telemetry payload scrubber).
 */
export function scrubTelemetryPayload(value: unknown): unknown {
  return scrubValue(value, []);
}
