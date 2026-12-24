const PREFIX = 'location-row-';

/** The element id of a location's row in the list, shared with the map beside it. */
export const locationRowId = (id: string) => `${PREFIX}${id}`;

/** The location whose row holds `target`, or `null` outside the rows. */
export function locationOfRow(target: EventTarget): string | null {
  const row = target instanceof Element ? target.closest(`[id^="${PREFIX}"]`) : null;
  return row === null ? null : row.id.slice(PREFIX.length);
}
