import { createHash } from 'node:crypto';

const UUID_TIME_LOW_START = 0;
const UUID_TIME_LOW_END = 8;
const UUID_TIME_MID_END = 12;
const UUID_TIME_HI_START = 13;
const UUID_TIME_HI_END = 16;
const UUID_CLOCK_SEQ_START = 17;
const UUID_CLOCK_SEQ_END = 20;
const UUID_NODE_END = 32;

/** The same id for the same seed, so a repeated seed finds its own rows. */
export function deterministicUuid(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex');
  return [
    hex.slice(UUID_TIME_LOW_START, UUID_TIME_LOW_END),
    hex.slice(UUID_TIME_LOW_END, UUID_TIME_MID_END),
    `4${hex.slice(UUID_TIME_HI_START, UUID_TIME_HI_END)}`,
    `8${hex.slice(UUID_CLOCK_SEQ_START, UUID_CLOCK_SEQ_END)}`,
    hex.slice(UUID_CLOCK_SEQ_END, UUID_NODE_END),
  ].join('-');
}
