/** The options filed under `key`; none when there are none. A key naming an inherited object member finds nothing. */
export function optionsByKey<T>(
  table: Readonly<Record<string, readonly T[]>>,
  key: string,
): readonly T[] {
  return (Object.hasOwn(table, key) ? table[key] : undefined) ?? [];
}
