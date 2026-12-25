import { getContentDefinition } from './content-definitions';

import type { ContentKind, ContentOf } from './content-definitions';
import type { SelectionMoment } from './selection-moment';

export interface ContentSelectionOptions {
  readonly at: SelectionMoment;
  /** Matched against the kind's `categoryOf`; `null` keeps every category. */
  readonly category: string | null;
  readonly limit: number;
}

export interface ContentSelection<K extends ContentKind> {
  readonly items: ReadonlyArray<ContentOf<K>>;
  /** More relevant records existed than `limit` allowed. */
  readonly isTruncated: boolean;
}

/**
 * Whether the first records of a dataset may be the wrong ones to show, so
 * more of it must be read before selecting. Kinds shown as a whole dataset
 * keep their window: it is what the chart or map displays.
 */
export function needsWiderRead(kind: ContentKind, category: string | null): boolean {
  const { rule, scale } = getContentDefinition(kind);
  return (
    scale !== 'dataset' &&
    (rule.isRelevant !== undefined ||
      rule.compare !== undefined ||
      (category !== null && rule.categoryOf !== undefined))
  );
}

/**
 * Applies a kind's own display rules to validated records: drop what is no
 * longer relevant, narrow to one category, order, then bound. The rules live
 * with each contract; this is the one place they are applied.
 */
export function selectContent<K extends ContentKind>(
  kind: K,
  records: ReadonlyArray<ContentOf<K>>,
  options: ContentSelectionOptions,
): ContentSelection<K> {
  const { isRelevant, categoryOf, compare } = getContentDefinition(kind).rule;
  const { at, category, limit } = options;

  const matching = records.filter(
    (record) =>
      (isRelevant?.(record, at) ?? true) &&
      (category === null || categoryOf === undefined || categoryOf(record) === category),
  );
  const ordered = compare === undefined ? matching : [...matching].sort(compare);

  return { items: ordered.slice(0, limit), isTruncated: ordered.length > limit };
}
