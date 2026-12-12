import { trimToNull } from '@lib/utils';

import type { ComposedLegalSection } from './legal-document-types';
import type { AppFormatters } from '../translation/translator';

const LEADING_SECTION_NUMBER_PATTERN = /^\d+\.\s+/;

export const EMPTY_PLACEHOLDER = '—';

export function orFallback(value: string | null | undefined, fallback: string): string {
  return trimToNull(value) ?? fallback;
}

export function formatOptionalPart(
  raw: string | null | undefined,
  format: (trimmed: string) => string,
): string {
  const trimmed = trimToNull(raw);
  return trimmed !== null ? format(trimmed) : '';
}

export function formatPostalAddress(parts: {
  readonly streetAddress: string;
  readonly postalCode: string;
  readonly city: string;
  readonly country?: string;
}): string {
  const postalCity = [parts.postalCode.trim(), parts.city.trim()]
    .filter((part) => part.length > 0)
    .join(' ');
  return [parts.streetAddress.trim(), postalCity, parts.country?.trim() ?? '']
    .filter((part) => part.length > 0)
    .join(', ');
}

/** Joins page path lists safely, returning an em-dash placeholder when no paths are bound. */
export function formatPagePaths(pagePaths: readonly string[]): string {
  const cleaned = pagePaths.map((path) => path.trim()).filter((path) => path.length > 0);
  return cleaned.length > 0 ? cleaned.join(', ') : EMPTY_PLACEHOLDER;
}

/** Formats an ISO calendar date string safely via the app formatter, falling back to raw text. */
export function formatOptionalCalendarDate(value: string, format: AppFormatters): string {
  const trimmed = trimToNull(value);
  if (trimmed === null) {
    return value;
  }
  try {
    return format.calendarDate(trimmed);
  } catch {
    return trimmed;
  }
}

/** Renumbers rendered document sections sequentially without gaps when conditional sections are omitted. */
export function numberDocumentSections(
  sections: readonly ComposedLegalSection[],
): readonly ComposedLegalSection[] {
  return sections.map((section, index) => {
    const baseHeading = section.heading.replace(LEADING_SECTION_NUMBER_PATTERN, '');
    return {
      ...section,
      heading: `${String(index + 1)}. ${baseHeading}`,
    };
  });
}
