import { stripHtml, trimToNull } from '@lib/utils';

/** Strips external HTML markup and drops blank results so blocks never render empty elements. */
export function plainTextOf(raw: string | undefined): string | undefined {
  return raw === undefined ? undefined : (trimToNull(stripHtml(raw)) ?? undefined);
}
