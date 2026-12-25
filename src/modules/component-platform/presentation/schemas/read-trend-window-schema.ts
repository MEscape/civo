import { z } from 'zod';

import { isOpaqueId, isUuid } from '@lib/utils';

import {
  COMPONENT_PLATFORM_VALIDATION_CODES as CODES,
  DATASET_ID_MAX_LENGTH,
  LIST_LIMITS,
  MAX_LIST_OFFSET,
  PROP_LIMITS,
} from '../../application/contracts/component-platform-constraints';

/**
 * A visitor moving a chart: which dataset of which website, which part of it.
 * Everything is untrusted; the use case scopes the dataset to the website and
 * bounds the window again. Uses the project's canonical `isUuid` and `isOpaqueId`
 * validators so presentation and domain agree on valid identifiers.
 */
export const readTrendWindowSchema = z.object({
  websiteId: z.string().refine(isUuid, { message: CODES.idInvalid }),
  datasetId: z
    .string()
    .trim()
    .refine((value) => isOpaqueId(value, DATASET_ID_MAX_LENGTH), { message: CODES.idInvalid }),
  series: z
    .string()
    .trim()
    .max(PROP_LIMITS.series)
    .transform((value) => (value === '' ? null : value))
    .nullable(),
  category: z.string().trim().max(PROP_LIMITS.category).optional(),
  limit: z.number().int().min(LIST_LIMITS.dataset.min).max(LIST_LIMITS.dataset.max),
  offset: z.number().int().min(0).max(MAX_LIST_OFFSET),
});
