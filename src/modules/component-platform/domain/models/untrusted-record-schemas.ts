import { isPlainObject, isUnsafePathSegment } from '@lib/utils';

import { COMPONENT_PLATFORM_VALIDATION_CODES as CODES } from '../errors/component-platform-errors';

import type { FieldSchema } from './field-schema';

function isJsonPrimitive(value: unknown): boolean {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

interface OpaqueRecordOptions {
  /** Upper bound on every nested value, so one record cannot carry an unbounded payload. */
  readonly maxNodes: number;
}

/**
 * A nested JSON object whose inner shape another module owns (a GeoJSON
 * geometry, validated by the map). Checks that every value is plain JSON,
 * every key is safe, and the total node count stays within `maxNodes`.
 */
export function opaqueRecord(
  options: OpaqueRecordOptions,
): FieldSchema<Readonly<Record<string, unknown>>> {
  return {
    isInstant: false,
    parse(raw) {
      if (!isPlainObject(raw)) {
        return { ok: false, failures: [{ code: CODES.typeInvalid, path: '' }] };
      }
      let remaining = options.maxNodes;
      const pending: unknown[] = [raw];
      while (pending.length > 0) {
        const node = pending.pop();
        remaining -= 1;
        if (remaining < 0) {
          return { ok: false, failures: [{ code: CODES.tooMany, path: '' }] };
        }
        if (Array.isArray(node)) {
          pending.push(...(node as unknown[]));
        } else if (isPlainObject(node)) {
          for (const [key, value] of Object.entries(node)) {
            if (isUnsafePathSegment(key)) {
              return { ok: false, failures: [{ code: CODES.typeInvalid, path: '' }] };
            }
            pending.push(value);
          }
        } else if (!isJsonPrimitive(node)) {
          return { ok: false, failures: [{ code: CODES.typeInvalid, path: '' }] };
        }
      }
      return { ok: true, value: raw };
    },
  };
}

interface ScalarMapOptions {
  readonly maxEntries: number;
  readonly maxKeyLength: number;
  readonly maxTextLength: number;
}

/**
 * Free-form record properties (a municipality's own fields). Only text,
 * finite numbers and booleans survive: nested values, nulls and oversized
 * entries are dropped one by one, so a single odd field never costs the
 * whole record. Not an object at all is a type error.
 */
export function scalarMap(
  options: ScalarMapOptions,
): FieldSchema<Readonly<Record<string, string | number | boolean>>> {
  const { maxEntries, maxKeyLength, maxTextLength } = options;
  return {
    isInstant: false,
    parse(raw) {
      if (!isPlainObject(raw)) {
        return { ok: false, failures: [{ code: CODES.typeInvalid, path: '' }] };
      }
      const kept: Record<string, string | number | boolean> = {};
      let count = 0;
      for (const [key, value] of Object.entries(raw)) {
        const isUsable =
          key.length > 0 &&
          key.length <= maxKeyLength &&
          !isUnsafePathSegment(key) &&
          (typeof value === 'boolean' ||
            (typeof value === 'number' && Number.isFinite(value)) ||
            (typeof value === 'string' && value.length <= maxTextLength));
        if (isUsable && count < maxEntries) {
          kept[key] = value;
          count += 1;
        }
      }
      return { ok: true, value: kept };
    },
  };
}
