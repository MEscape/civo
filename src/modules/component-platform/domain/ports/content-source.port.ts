import type { ConflictAppError, InfrastructureAppError, NotFoundAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { ContentKind, ContentOf } from '../content/content-definitions';
import type { ContentProvenance } from '../models/content-provenance';
import type { DatasetId, WebsiteId } from '../models/ids';

/** Why a source could not deliver: all three are outcomes callers can tell apart. */
export type ContentSourceError = NotFoundAppError | ConflictAppError | InfrastructureAppError;

export interface ContentRequest<K extends ContentKind> {
  readonly kind: K;
  readonly datasetId: DatasetId;
  /** From the render context, never from component props: the dataset must belong to this website. */
  readonly websiteId: WebsiteId;
  readonly window: ContentWindow;
  /** Take as many records as the source allows in one read instead of failing when `limit` is more. */
  readonly shouldFitSourceBudget?: boolean;
}

/** Which records of the dataset are wanted: `limit` from `offset`. */
export interface ContentWindow {
  readonly limit: number;
  readonly offset: number;
}

export interface ContentBatch<K extends ContentKind> {
  /** The most records one read of this dataset may ask for; `null` when the source declares no budget. */
  readonly maxWindowRecords: number | null;
  /** Where the records came from; `null` when the source carries no evidence. */
  readonly provenance: ContentProvenance | null;
  /** Records of this window that broke the contract or the mapping. */
  readonly rejected: number;
  /** Only records that satisfy the canonical contract. Rejected records are counted, never shown. */
  readonly items: ReadonlyArray<ContentOf<K>>;
  /** The dataset holds records beyond the window: the view shows part of it. */
  readonly isTruncated: boolean;
}

/**
 * Delivers canonical records from a bound dataset. Adapters translate every
 * transport failure into this module's own error kinds and never return a
 * record that failed its contract.
 */
export interface ContentSource {
  list<K extends ContentKind>(
    request: ContentRequest<K>,
  ): AppResultAsync<ContentBatch<K>, ContentSourceError>;
}
