import { z } from 'zod';

import {
  BOOKING_ID_MAX_LENGTH,
  SERVICE_LIMITS,
  SERVICE_ORIGINS,
} from '../../application/contracts/booking-constraints';

import { pageParams, param, textParam } from './list-params-schema';

import type { RawParams } from './list-params-schema';
import type { ServiceOriginKind } from '../../application/contracts/booking-constraints';

/** The states a list of services can be narrowed to. The list starts on the running ones. */
export const SERVICE_STATUS_FILTERS = ['active', 'inactive', 'all'] as const;
export type ServiceStatusFilter = (typeof SERVICE_STATUS_FILTERS)[number];

export interface ServiceListParams {
  readonly search: string | undefined;
  readonly category: string | undefined;
  readonly origin: ServiceOriginKind | undefined;
  readonly status: ServiceStatusFilter;
  /** As the address carries it: untrusted, resolved and clamped by the use case. */
  readonly page: { readonly page: unknown; readonly pageSize: unknown };
}

const paramsSchema = z.object({
  q: textParam(SERVICE_LIMITS.searchMax),
  category: textParam(SERVICE_LIMITS.categoryMax),
  origin: param(z.enum(SERVICE_ORIGINS)),
  status: param(z.enum(SERVICE_STATUS_FILTERS)),
  ...pageParams,
});

/**
 * What the address of the services list asks for, read without trusting it: a value that does not
 * fit is the default, never an error page. A list with no status asked for shows the running
 * services; the page and its size are resolved by the use case.
 */
export function parseServiceListParams(raw: RawParams): ServiceListParams {
  const parsed = paramsSchema.parse(raw);
  return {
    search: parsed.q,
    category: parsed.category,
    origin: parsed.origin,
    status: parsed.status ?? 'active',
    page: { page: parsed.page, pageSize: parsed.pageSize },
  };
}

/** The status the use case filters by: `all` is no filter. */
export function statusOf(status: ServiceStatusFilter): 'active' | 'inactive' | undefined {
  return status === 'all' ? undefined : status;
}

/** What the address of the adopt screen asks for. */
export interface AdoptParams {
  readonly search: string | undefined;
  readonly source: string | undefined;
  /** The service picked in the list, if any, and the location it was picked from. */
  readonly service: string | undefined;
  readonly from: string | undefined;
  readonly page: { readonly page: unknown; readonly pageSize: unknown };
}

const adoptSchema = z.object({
  q: textParam(SERVICE_LIMITS.searchMax),
  source: textParam(BOOKING_ID_MAX_LENGTH),
  service: textParam(BOOKING_ID_MAX_LENGTH),
  from: textParam(BOOKING_ID_MAX_LENGTH),
  ...pageParams,
});

export function parseAdoptParams(raw: RawParams): AdoptParams {
  const parsed = adoptSchema.parse(raw);
  return {
    search: parsed.q,
    source: parsed.source,
    service: parsed.service,
    from: parsed.from,
    page: { page: parsed.page, pageSize: parsed.pageSize },
  };
}
