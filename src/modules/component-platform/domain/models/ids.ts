import { createIdParser } from '@lib/result';
import { isUuid } from '@lib/utils';
import type { Brand } from '@lib/utils';

import {
  COMPONENT_PLATFORM_VALIDATION_CODES as CODES,
  fieldValidationFailed,
} from '../errors/component-platform-errors';

/**
 * The website a page is rendered for.
 *
 * Branded here: this module never imports another module's id type.
 */
export type WebsiteId = Brand<string, 'WebsiteId'>;

/**
 * The dataset a component is bound to.
 *
 * Branded here for the same reason.
 */
export type DatasetId = Brand<string, 'DatasetId'>;

/** Bound for a dataset id: data-sources treats it as opaque text, and so does this module. */
export const DATASET_ID_MAX_LENGTH = 128;

function isValidDatasetId(raw: string): boolean {
  return raw.length > 0 && raw.length <= DATASET_ID_MAX_LENGTH;
}

/*
 * Brand constructors: the casts are only permitted here.
 * Infrastructure calls `to…` for ids read from storage; request values go
 * through `parse…`.
 */
export function toWebsiteId(raw: string): WebsiteId {
  return raw as WebsiteId;
}

export function toDatasetId(raw: string): DatasetId {
  return raw as DatasetId;
}

/**
 * Brands and lowercases a website UUID that arrived from an external/request
 * boundary.
 */
export const parseWebsiteId = createIdParser({
  isValid: isUuid,
  brand: (raw) => toWebsiteId(raw.toLowerCase()),
  mapError: () => fieldValidationFailed('websiteId', CODES.idInvalid),
});

/**
 * Parses and brands a dataset id that arrived from an external/request
 * boundary.
 */
export const parseDatasetId = createIdParser({
  isValid: isValidDatasetId,
  brand: toDatasetId,
  mapError: () => fieldValidationFailed('datasetId', CODES.idInvalid),
});
