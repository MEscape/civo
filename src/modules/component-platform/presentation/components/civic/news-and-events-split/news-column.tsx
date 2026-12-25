import type { ReactNode } from 'react';

import { ClampedText } from '@components/shared/page-parts.client';

import { NewsCard } from '../../shared/news-card';
import { plainTextOf } from '../../shared/plain-text';

import { SplitColumn } from './split-column';
import { SplitList } from './split-list';

import type { ContentListView } from '../../../../application/contracts/content-views';

interface NewsColumnProps {
  readonly heading: string;
  /** What replaces the list while its source is unavailable. */
  readonly unavailableText: string;
  /** What replaces the list when the source is empty. */
  readonly emptyText: string;
  readonly showMoreLabel: string;
  readonly showLessLabel: string;
  /** `null`: the source failed. */
  readonly list: ContentListView<'NewsItem'> | null;
  readonly badge?: ReactNode;
  /** The date of an article, formatted for the request's locale by the caller. */
  readonly formatDay: (instant: string) => string;
}

/** The news half of the split. A failing source degrades this column only. */
export function NewsColumn({
  heading,
  unavailableText,
  emptyText,
  showMoreLabel,
  showLessLabel,
  list,
  badge,
  formatDay,
}: NewsColumnProps) {
  return (
    <SplitColumn heading={heading} badge={badge}>
      {list !== null && list.items.length > 0 ? (
        <SplitList>
          {list.items.map((item) => {
            const description = plainTextOf(item.excerpt) ?? plainTextOf(item.content);

            return (
              <li key={item.id}>
                <NewsCard
                  item={item}
                  dateLabel={formatDay(item.publishedAt)}
                  description={
                    description !== undefined ? (
                      <ClampedText
                        text={description}
                        showMoreLabel={showMoreLabel}
                        showLessLabel={showLessLabel}
                        className="text-sm text-copy-muted"
                      />
                    ) : undefined
                  }
                />
              </li>
            );
          })}
        </SplitList>
      ) : (
        <p className="text-sm text-copy-muted">{list === null ? unavailableText : emptyText}</p>
      )}
    </SplitColumn>
  );
}
