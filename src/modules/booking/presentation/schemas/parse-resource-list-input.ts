import { z } from 'zod';

import { RESOURCE_LIMITS, RESOURCE_TYPES } from '../../application/contracts/booking-constraints';

import { pageParams, param, textParam } from './list-params-schema';

import type { RawParams } from './list-params-schema';

/** The kinds a list of resources can be narrowed to: everything but a person. */
export const RESOURCE_KIND_FILTERS = RESOURCE_TYPES.filter((kind) => kind !== 'employee');

export interface ResourceListParams {
  readonly search: string | undefined;
  readonly type: string | undefined;
  /** As the address carries it: untrusted, resolved and clamped by the use case. */
  readonly page: { readonly page: unknown; readonly pageSize: unknown };
}

const paramsSchema = z.object({
  q: textParam(RESOURCE_LIMITS.searchMax),
  type: param(z.enum(RESOURCE_KIND_FILTERS)),
  ...pageParams,
});

/**
 * What the address of the resources list asks for, read without trusting it: a value that does not
 * fit is the default, never an error page. The page and its size are resolved by the use case.
 */
export function parseResourceListParams(raw: RawParams): ResourceListParams {
  const parsed = paramsSchema.parse(raw);
  return {
    search: parsed.q,
    type: parsed.type,
    page: { page: parsed.page, pageSize: parsed.pageSize },
  };
}
