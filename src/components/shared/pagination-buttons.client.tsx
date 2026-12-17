'use client';

import { useTranslations } from '@i18n/client';

import { cn } from '@lib/utils';

import {
  PAGER_FOCUS,
  PAGER_ITEM,
  pageEntryKey,
  pagerPageClass,
  visiblePages,
} from './pagination-parts';

export interface PaginationButtonsProps {
  readonly page: number;
  readonly pageCount: number;
  readonly onPage: (page: number) => void;
  /** Names the landmark, e.g. "Pages of exceptions". */
  readonly label: string;
}

/**
 * Client-state pager matching `Pagination` visually for in-form lists. Renders nothing for a
 * single page.
 */
export function PaginationButtons({ page, pageCount, onPage, label }: PaginationButtonsProps) {
  const t = useTranslations('app');
  if (pageCount <= 1) {
    return null;
  }

  const entries = visiblePages(page, pageCount);
  const step = (target: number, text: string, isEnabled: boolean) => (
    <button
      type="button"
      disabled={!isEnabled}
      onClick={() => {
        onPage(target);
      }}
      className={cn(PAGER_ITEM, PAGER_FOCUS, isEnabled ? 'hover:bg-canvas' : 'opacity-50')}
    >
      {text}
    </button>
  );

  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap items-center gap-1">
        <li>{step(page - 1, t('pagination.previous'), page > 1)}</li>
        {entries.map((entry, index) => {
          const key = pageEntryKey(entry, entries, index);
          if (entry === null) {
            return (
              <li key={key} aria-hidden="true" className="px-1 text-copy-muted">
                {'\u2026'}
              </li>
            );
          }
          return (
            <li key={key}>
              <button
                type="button"
                aria-label={t('pagination.page', { page: entry })}
                aria-current={entry === page ? 'page' : undefined}
                onClick={() => {
                  onPage(entry);
                }}
                className={pagerPageClass(entry === page)}
              >
                {entry}
              </button>
            </li>
          );
        })}
        <li>{step(page + 1, t('pagination.next'), page < pageCount)}</li>
      </ul>
    </nav>
  );
}
