import { z } from 'zod';

import {
  DATASET_ID_MAX_LENGTH,
  LIST_LIMITS,
  MAX_LIST_OFFSET,
  PROP_LIMITS,
} from '../../application/contracts/component-platform-constraints';

/**
 * A visitor moving a chart: which dataset of which website, which part of it.
 * Everything is untrusted; the use case scopes the dataset to the website and
 * bounds the window again.
 */
export const readTrendWindowSchema = z.object({
  websiteId: z.uuid(),
  datasetId: z.string().min(1).max(DATASET_ID_MAX_LENGTH),
  series: z.string().max(PROP_LIMITS.series).nullable(),
  category: z.string().max(PROP_LIMITS.category).optional(),
  limit: z.number().int().min(LIST_LIMITS.dataset.min).max(LIST_LIMITS.dataset.max),
  offset: z.number().int().min(0).max(MAX_LIST_OFFSET),
});
