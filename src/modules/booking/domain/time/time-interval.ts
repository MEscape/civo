import { laterOf } from './instant';

import type { Instant } from './instant';

export interface TimeInterval {
  readonly start: Instant;
  readonly end: Instant;
}

export function createInterval(start: Instant, end: Instant): TimeInterval | null {
  return end > start ? { start, end } : null;
}

export function intervalsOverlap(a: TimeInterval, b: TimeInterval): boolean {
  return a.start < b.end && b.start < a.end;
}

export function intervalContains(outer: TimeInterval, inner: TimeInterval): boolean {
  return outer.start <= inner.start && inner.end <= outer.end;
}

export function mergeIntervals(intervals: readonly TimeInterval[]): TimeInterval[] {
  const sorted = [...intervals].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: TimeInterval[] = [];
  for (const interval of sorted) {
    const last = merged.at(-1);
    if (last !== undefined && interval.start <= last.end) {
      merged[merged.length - 1] = { start: last.start, end: laterOf(last.end, interval.end) };
    } else {
      merged.push(interval);
    }
  }
  return merged;
}

export function intervalsAtDepth(
  intervals: readonly TimeInterval[],
  depth: number,
): TimeInterval[] {
  const edges = intervals
    .flatMap(({ start, end }) => [
      { at: start, step: 1 },
      { at: end, step: -1 },
    ])
    .sort((a, b) => a.at - b.at || a.step - b.step);
  const full: TimeInterval[] = [];
  let count = 0;
  let fullSince: Instant | null = null;
  for (const { at, step } of edges) {
    count += step;
    if (fullSince === null && count >= depth) {
      fullSince = at;
    } else if (fullSince !== null && count < depth) {
      const span = createInterval(fullSince, at);
      if (span !== null) {
        full.push(span);
      }
      fullSince = null;
    }
  }
  return mergeIntervals(full);
}

/** Single-pass intersection of two normalized interval lists. */
export function intersectIntervals(
  a: readonly TimeInterval[],
  b: readonly TimeInterval[],
): TimeInterval[] {
  const result: TimeInterval[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const left = a[i];
    const right = b[j];
    if (left === undefined || right === undefined) {
      break;
    }
    const start = laterOf(left.start, right.start);
    const end = left.end <= right.end ? left.end : right.end;
    const overlap = createInterval(start, end);
    if (overlap !== null) {
      result.push(overlap);
    }
    if (left.end <= right.end) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return result;
}

export function subtractIntervals(
  list: readonly TimeInterval[],
  removals: readonly TimeInterval[],
): TimeInterval[] {
  const result: TimeInterval[] = [];
  let removalIndex = 0;
  for (const interval of list) {
    let cursor = interval.start;
    while (removalIndex < removals.length && cursor < interval.end) {
      const removal = removals[removalIndex];
      if (removal === undefined || removal.start >= interval.end) {
        break;
      }
      const kept = createInterval(cursor, removal.start);
      if (kept !== null) {
        result.push(kept);
      }
      cursor = laterOf(cursor, removal.end);
      if (removal.end > interval.end) {
        break;
      }
      removalIndex += 1;
    }
    const rest = createInterval(cursor, interval.end);
    if (rest !== null) {
      result.push(rest);
    }
  }
  return result;
}

function firstEndingAfter(list: readonly TimeInterval[], instant: Instant): number {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const candidate = list[middle];
    if (candidate !== undefined && candidate.end <= instant) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

export function listCovers(list: readonly TimeInterval[], target: TimeInterval): boolean {
  const candidate = list[firstEndingAfter(list, target.start)];
  return candidate !== undefined && intervalContains(candidate, target);
}

export function findOverlap(
  list: readonly TimeInterval[],
  target: TimeInterval,
): TimeInterval | null {
  const candidate = list[firstEndingAfter(list, target.start)];
  return candidate !== undefined && intervalsOverlap(candidate, target) ? candidate : null;
}

export function listOverlaps(list: readonly TimeInterval[], target: TimeInterval): boolean {
  return findOverlap(list, target) !== null;
}
