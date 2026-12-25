import type { ValidationAppError } from '@lib/errors';

import type {
  ContentKind,
  ContentOf,
  ContentSourceError,
  RenderMode,
} from './component-platform-constraints';
import type { ContentProvenance } from '../../domain/models/content-provenance';

/**
 * Where the records came from, so the UI can be honest about it.
 * `sample` carries the error code that made the editor fall back, or `null`
 * when nothing is bound yet.
 */
export type ContentOrigin =
  | {
      readonly kind: 'live';
      /** Evidence of every contributing dataset that carries some. */
      readonly sources: readonly ContentProvenance[];
      /** Records that could not be shown because they broke the contract. */
      readonly rejected: number;
    }
  | { readonly kind: 'unbound' }
  | { readonly kind: 'sample'; readonly cause: string | null };

export interface ContentListView<K extends ContentKind> {
  /** The smallest declared read budget of the contributing datasets, if any. */
  readonly maxWindowRecords: number | null;
  readonly items: ReadonlyArray<ContentOf<K>>;
  readonly origin: ContentOrigin;
  /** More relevant records existed than the limit allowed. */
  readonly isTruncated: boolean;
}

/** What a data component asks for. Plain strings: props are untrusted until the use case parses them. */
export interface ContentListRequest<K extends ContentKind> {
  readonly kind: K;
  readonly mode: RenderMode;
  /** From the render context, never from component props. */
  readonly websiteId: string;
  readonly datasetId?: string | undefined;
  /** Further datasets read together with `datasetId`; all must provide the same kind. */
  readonly additionalDatasetIds?: readonly string[] | undefined;
  readonly category?: string | undefined;
  /** How many records are shown; the Limit an editor set. Bounded by the kind's scale. */
  readonly limit?: number | undefined;
  /** Where the window starts, for a view the visitor moves (a chart panned, a map moved). */
  readonly offset?: number | undefined;
}

/**
 * Why a list could not be produced. A malformed website id is a bug
 * upstream, so it is reported as validation, not as "not found".
 */
export type ContentLoadError = ContentSourceError | ValidationAppError;

/** What the editor asks for to offer category choices. Plain strings: ids and kinds come from the route. */
export interface ContentCategoriesRequest {
  /** From the authorized page, never from a request body. */
  readonly websiteId: string;
  /** The kinds whose sample categories are needed (components that are not bound yet). */
  readonly kinds: readonly string[];
  readonly datasets: ReadonlyArray<{ readonly id: string; readonly kind: string }>;
}

/** Distinct category values, sorted. */
export interface ContentCategoriesView {
  readonly byDataset: Readonly<Record<string, readonly string[]>>;
  readonly sampleByKind: Readonly<Record<string, readonly string[]>>;
}
