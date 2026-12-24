const LIKE_SPECIALS = /[\\%_]/g;

/** The `ILIKE` pattern of names that contain what was typed, its wildcards read as plain signs; `null` when nothing was. */
export function containsPattern(search: string | undefined): string | null {
  const text = search?.trim() ?? '';
  return text === '' ? null : `%${text.replace(LIKE_SPECIALS, '\\$&')}%`;
}
