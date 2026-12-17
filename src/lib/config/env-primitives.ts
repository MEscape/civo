import { z } from 'zod';

/**
 * Building blocks shared by the per-domain env schemas.
 *
 * Environment values are strings (or absent), so each primitive states how a
 * string becomes a typed value. Pure Zod, no Node built-ins and no server
 * dependency: it is imported by the public schema too, which can sit in a
 * browser bundle.
 */

const DECIMAL_INTEGER_PATTERN = /^-?\d+$/;
const IPV6_GROUPS = 8;
const IPV6_GROUP_WIDTH = 4;
const IPV4_MAPPED_PREFIX_GROUPS = 5;
const IPV4_MAPPED_MARKER = 'ffff';
const ZERO_GROUP = '0000';

/** Returns `value.trim()` when non-blank, or `undefined` when absent or whitespace-only. */
export function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === '' ? undefined : trimmed;
}

/** A trimmed string containing at least one non-whitespace character. */
export const nonBlankString = z.string().trim().min(1);

/**
 * An environment flag is exactly the text `true` or `false`; absent means
 * `defaultValue`. `z.coerce.boolean()` is not used: it turns every non-empty
 * string, including "false", into `true`.
 */
export const booleanFlag = (defaultValue: boolean) =>
  z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? defaultValue : value === 'true'));

/** A comma-separated list. Entries are trimmed, empty entries dropped; absent means `[]`. */
export const commaSeparatedList = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0),
  );

interface IntegerSettingBounds {
  /** Inclusive lower bound. Defaults to 1: every numeric setting here is a count, size or duration. */
  readonly min?: number;
  /** Inclusive upper bound. Unbounded when omitted. */
  readonly max?: number;
}

/**
 * A base-10 integer within `[min, max]`; `defaultValue` when the variable is absent.
 * Rejects blank strings, hex (`0x10`), and scientific notation (`1e2`) that `z.coerce.number()`
 * would silently accept.
 */
export const integerSetting = (
  defaultValue: number,
  { min = 1, max }: IntegerSettingBounds = {},
) => {
  const bounded = z.number().int().min(min);
  const ranged = max === undefined ? bounded : bounded.max(max);
  return z
    .string()
    .trim()
    .regex(DECIMAL_INTEGER_PATTERN, 'Must be a whole number.')
    .transform(Number)
    .pipe(ranged)
    .optional()
    .transform((value) => value ?? defaultValue);
};

/** An http(s) URL. Other schemes (`javascript:`, `file:`, `ftp:`) are never a valid endpoint here. */
export const httpUrl = z.url({ protocol: /^https?$/, error: 'Must be an http(s) URL.' });

/**
 * A PostgreSQL connection URL. A password containing reserved characters
 * (`@ : / ? # %`) must be percent-encoded.
 */
export const postgresUrl = z.url({
  protocol: /^postgres(ql)?$/,
  error: 'Must be a PostgreSQL connection URL: postgresql://user:password@host:5432/database.',
});

function expandIpv6MaskGroups(part: string): string[] {
  if (part === '') {
    return [];
  }
  return part
    .split(':')
    .flatMap((group) =>
      group.includes('.') ? [ZERO_GROUP, ZERO_GROUP] : [group.padStart(IPV6_GROUP_WIDTH, '0')],
    );
}

/** True when a syntactically valid IPv6 address is in the IPv4-mapped `::ffff:0:0/96` range. */
function isIpv4MappedIpv6(address: string): boolean {
  const lower = address.toLowerCase();
  const doubleColon = lower.indexOf('::');
  const left = expandIpv6MaskGroups(doubleColon === -1 ? lower : lower.slice(0, doubleColon));
  const right = doubleColon === -1 ? [] : expandIpv6MaskGroups(lower.slice(doubleColon + 2));
  const zeros = doubleColon === -1 ? 0 : IPV6_GROUPS - left.length - right.length;
  const groups = [...left, ...Array.from({ length: zeros }, () => ZERO_GROUP), ...right];
  return (
    groups.slice(0, IPV4_MAPPED_PREFIX_GROUPS).every((group) => group === ZERO_GROUP) &&
    groups[IPV4_MAPPED_PREFIX_GROUPS] === IPV4_MAPPED_MARKER
  );
}

const ipOrCidrSchema = z.union([z.ipv4(), z.ipv6(), z.cidrv4(), z.cidrv6()]);
const cidrV6Schema = z.cidrv6();

/**
 * One entry in `AUTH_TRUSTED_PROXIES`: an IPv4/IPv6 address or CIDR range. IPv4-mapped IPv6
 * CIDR ranges (`::ffff:10.0.0.0/104`) are rejected here just as `rate-limit/ip-address.ts`
 * rejects them at runtime, because hops are normalized to plain IPv4 before matching.
 */
export const trustedProxyEntry = z.string().refine(
  (entry) => {
    if (!ipOrCidrSchema.safeParse(entry).success) {
      return false;
    }
    if (entry.includes('/') && cidrV6Schema.safeParse(entry).success) {
      const address = entry.slice(0, entry.lastIndexOf('/'));
      return !isIpv4MappedIpv6(address);
    }
    return true;
  },
  {
    error: 'Must be an IPv4/IPv6 address or CIDR range (write IPv4-mapped ranges as plain IPv4).',
  },
);
