import { getContentDefinition } from '../../domain/content/content-definitions';
import { selectContent } from '../../domain/content/select-content';

import { mergeItems, mergeOrigins, smallestWindowBudget } from './merge-batches';

import type { ContentKind } from '../../domain/content/content-definitions';
import type { ContentSelectionOptions } from '../../domain/content/select-content';
import type { ContentBatch } from '../../domain/ports/content-source.port';
import type { ContentListView } from '../contracts/content-views';

/** Labelled placeholder records; `cause` names why they are shown. */
export function sampleView<K extends ContentKind>(
  kind: K,
  selection: ContentSelectionOptions,
  cause: string | null,
): ContentListView<K> {
  const samples = getContentDefinition(kind).sample(selection.at.now);
  return {
    ...selectContent(kind, samples, selection),
    maxWindowRecords: null,
    origin: { kind: 'sample', cause },
  };
}

/** The records of every bound dataset, selected by the kind's own rules. */
export function liveView<K extends ContentKind>(
  kind: K,
  selection: ContentSelectionOptions,
  batches: ReadonlyArray<ContentBatch<K>>,
): ContentListView<K> {
  const { items, isTruncated } = selectContent(kind, mergeItems(batches), selection);
  return {
    items,
    isTruncated: isTruncated || batches.some((batch) => batch.isTruncated),
    maxWindowRecords: smallestWindowBudget(batches),
    origin: mergeOrigins(batches),
  };
}
