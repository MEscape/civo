import { CONTENT_LIMITS } from '../content/content-limits';

/**
 * Upper bounds shared by the editor-facing props of every component. A prop
 * that names a value of a record (its id, category or series) allows what the
 * record's contract allows: a tighter bound would drop a value the data holds.
 */
export const PROP_LIMITS = {
  heading: 120,
  label: 80,
  text: 500,
  longText: 5_000,
  url: 2_048,
  id: CONTENT_LIMITS.id,
  category: CONTENT_LIMITS.label,
  series: CONTENT_LIMITS.title,
} as const;
