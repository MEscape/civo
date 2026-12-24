import { z } from 'zod';

import { LOCATION_LIMITS } from '../../application/contracts/booking-constraints';

import { pageParams, param, textParam } from './list-params-schema';

import type { RawParams } from './list-params-schema';

/** The states a list of locations can be narrowed to; no value means all of them. */
export const LOCATION_STATUS_FILTERS = ['all', 'active', 'inactive'] as const;
export type LocationStatusFilter = (typeof LOCATION_STATUS_FILTERS)[number];

export interface LocationListParams {
  readonly search: string | undefined;
  readonly status: LocationStatusFilter;
  /** As the address carries it: untrusted, resolved and clamped by the use case. */
  readonly page: { readonly page: unknown; readonly pageSize: unknown };
}

const paramsSchema = z.object({
  q: textParam(LOCATION_LIMITS.searchMax),
  status: param(z.enum(['active', 'inactive'])),
  ...pageParams,
});

/**
 * What the address of the locations list asks for, read without trusting it: a value that does not
 * fit is the default, never an error page. The page and its size are resolved by the use case.
 */
export function parseLocationListParams(raw: RawParams): LocationListParams {
  const parsed = paramsSchema.parse(raw);
  return {
    search: parsed.q,
    status: parsed.status ?? 'all',
    page: { page: parsed.page, pageSize: parsed.pageSize },
  };
}

/** The `isActive` filter a status asks for, or none. */
export function isActiveOf(status: LocationStatusFilter): boolean | undefined {
  return status === 'all' ? undefined : status === 'active';
}
