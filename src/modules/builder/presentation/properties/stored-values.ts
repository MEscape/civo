/** The text a stored prop holds, or `null` while nothing is chosen (a blank value counts as unset). */
export function storedText(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

/** The texts a stored list prop holds; blank or foreign entries are left out. */
export function storedTexts(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => storedText(entry) !== null)
    : [];
}
