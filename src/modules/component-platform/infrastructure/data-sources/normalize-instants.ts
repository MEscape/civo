import { MS_PER_MINUTE } from '@lib/utils';

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?$/i;

const MAX_HOUR = 23;
const MAX_MINUTE_OR_SECOND = 59;
const MINUTES_PER_HOUR = 60;
const MILLISECOND_DIGITS = 3;
const OFFSET_HOUR_END = 3;
const OFFSET_MINUTE_START = 3;
const OFFSET_MINUTE_WITH_COLON_START = 4;

interface DateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

function isExactCalendarDate({ year, month, day }: DateParts): boolean {
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function parseOffsetMs(zone: string | undefined): number | null {
  if (zone === undefined || zone.toUpperCase() === 'Z') {
    return 0;
  }
  const sign = zone.startsWith('-') ? -1 : 1;
  const hours = Number(zone.slice(1, OFFSET_HOUR_END));
  const minuteStart = zone.includes(':') ? OFFSET_MINUTE_WITH_COLON_START : OFFSET_MINUTE_START;
  const minutes = Number(zone.slice(minuteStart));
  if (hours > MAX_HOUR || minutes > MAX_MINUTE_OR_SECOND) {
    return null;
  }
  return sign * (hours * MINUTES_PER_HOUR + minutes) * MS_PER_MINUTE;
}

function parseIsoDateOnly(trimmed: string): string | null {
  const match = DATE_ONLY_PATTERN.exec(trimmed);
  if (match === null) {
    return null;
  }
  const parts: DateParts = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
  if (!isExactCalendarDate(parts)) {
    return null;
  }
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).toISOString();
}

function parseIsoDateTime(trimmed: string): string | null {
  const match = DATE_TIME_PATTERN.exec(trimmed);
  if (match === null) {
    return null;
  }
  const parts: DateParts = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] === undefined ? 0 : Number(match[6]);
  const millisecond =
    match[7] === undefined
      ? 0
      : Number(match[7].slice(0, MILLISECOND_DIGITS).padEnd(MILLISECOND_DIGITS, '0'));
  const offsetMs = parseOffsetMs(match[8]);

  if (
    !isExactCalendarDate(parts) ||
    hour > MAX_HOUR ||
    minute > MAX_MINUTE_OR_SECOND ||
    second > MAX_MINUTE_OR_SECOND ||
    offsetMs === null
  ) {
    return null;
  }

  const instantMs =
    Date.UTC(parts.year, parts.month - 1, parts.day, hour, minute, second, millisecond) - offsetMs;
  return Number.isFinite(instantMs) ? new Date(instantMs).toISOString() : null;
}

function toCanonicalInstant(value: unknown): unknown {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? value : value.toISOString();
  }
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return parseIsoDateOnly(trimmed) ?? parseIsoDateTime(trimmed) ?? value;
}

/**
 * The mapping engine's date transforms yield `Date` objects, and external sources
 * emit ISO dates/timestamps with arbitrary precision or offsets. The canonical
 * contracts require one exact UTC millisecond shape (`YYYY-MM-DDTHH:mm:ss.sssZ`),
 * so declared instant fields are normalized deterministically here at the boundary:
 * invalid calendar dates are never silently rolled over, and timezone-less ISO
 * timestamps are interpreted as UTC rather than the server's local time zone.
 */
export function normalizeInstants(
  values: Readonly<Record<string, unknown>>,
  instantFields: readonly string[],
): Record<string, unknown> {
  const normalized: Record<string, unknown> = { ...values };
  for (const field of instantFields) {
    if (field in normalized) {
      normalized[field] = toCanonicalInstant(normalized[field]);
    }
  }
  return normalized;
}
