import { optionalField, text, url } from '../models/field-schema';

import { CONTENT_LIMITS as LIMITS } from './content-limits';

/**
 * The fields almost every record shares, so a limit is chosen once. Names and
 * labels are trimmed: a padded category must equal the one an editor picked.
 */
export const recordId = () => text({ min: 1, max: LIMITS.id });
export const title = () => text({ min: 1, max: LIMITS.title, trim: true });
export const label = () => optionalField(text({ max: LIMITS.label, trim: true }));
export const shortText = () => optionalField(text({ max: LIMITS.shortText }));
export const longText = () => optionalField(text({ max: LIMITS.longText }));
export const imageUrl = () => optionalField(url({ max: LIMITS.url, allowRelative: false }));
export const linkTarget = () => url({ max: LIMITS.url, allowRelative: true });
export const optionalLinkTarget = () => optionalField(linkTarget());

/** Canonical instants share one string form, so text order is time order. Locale-independent. */
export function compareText(first: string, second: string): number {
  if (first === second) {
    return 0;
  }
  return first < second ? -1 : 1;
}
