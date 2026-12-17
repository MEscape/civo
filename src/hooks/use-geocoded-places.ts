'use client';

import { useEffect, useRef, useState } from 'react';

import { searchAddresses } from '@lib/geocoding';
import { isBlank } from '@lib/utils';

import { useCookieConsent } from './use-cookie-consent';

export interface PlaceToLocate {
  readonly id: string;
  /** The written address; `null` or blank places nothing. */
  readonly address: string | null;
}

export interface LocatedPlace {
  readonly lng: number;
  readonly lat: number;
}

const STORAGE_PREFIX = 'geocode:';
const MAX_MEMORY_ENTRIES = 500;
const MAX_CONCURRENT_REQUESTS = 5;
const MIN_LONGITUDE = -180;
const MAX_LONGITUDE = 180;
const MIN_LATITUDE = -90;
const MAX_LATITUDE = 90;

const memory = new Map<string, LocatedPlace | null>();

const EMPTY_GEOCODED_PLACES: {
  readonly places: Readonly<Record<string, LocatedPlace>>;
  readonly isSettled: boolean;
} = { places: {}, isSettled: false };

function isValidCoordinate(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isLocatedPlace(value: unknown): value is LocatedPlace {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    isValidCoordinate(candidate['lng'], MIN_LONGITUDE, MAX_LONGITUDE) &&
    isValidCoordinate(candidate['lat'], MIN_LATITUDE, MAX_LATITUDE)
  );
}

function setMemoryCache(key: string, value: LocatedPlace | null): void {
  if (memory.has(key)) {
    memory.delete(key);
  } else if (memory.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memory.keys().next().value;
    if (oldestKey !== undefined) {
      memory.delete(oldestKey);
    }
  }
  memory.set(key, value);
}

function readCached(key: string): LocatedPlace | null | undefined {
  if (memory.has(key)) {
    const value = memory.get(key) ?? null;
    setMemoryCache(key, value);
    return value;
  }
  try {
    const stored = window.sessionStorage.getItem(STORAGE_PREFIX + key);
    if (stored === null) {
      return undefined;
    }
    const parsed: unknown = JSON.parse(stored);
    if (parsed !== null && !isLocatedPlace(parsed)) {
      window.sessionStorage.removeItem(STORAGE_PREFIX + key);
      return undefined;
    }
    setMemoryCache(key, parsed);
    return parsed;
  } catch {
    // Storage can be blocked, full, or contain corrupt JSON: ask again next time.
    return undefined;
  }
}

function remember(key: string, value: LocatedPlace | null): void {
  setMemoryCache(key, value);
  try {
    window.sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // See `readCached`.
  }
}

interface PendingGeocode {
  readonly key: string;
  readonly text: string;
  readonly ids: string[];
}

/**
 * Resolves written addresses to coordinates for map pins. Each unique address is requested once
 * per browser session with bounded concurrency; unresolvable addresses are omitted so remaining
 * pins still render.
 */
export function useGeocodedPlaces(
  places: readonly PlaceToLocate[],
  options: { readonly accessToken: string | null; readonly language: string },
): {
  readonly places: Readonly<Record<string, LocatedPlace>>;
  /** Every address has been asked about (or answered from the session's memory). */
  readonly isSettled: boolean;
} {
  const [state, setState] = useState<{
    readonly places: Readonly<Record<string, LocatedPlace>>;
    readonly isSettled: boolean;
  }>(EMPTY_GEOCODED_PLACES);
  const { canRenderExternalMaps } = useCookieConsent();
  const { accessToken, language } = options;
  const canGeocode = canRenderExternalMaps(!isBlank(accessToken));
  const signature = JSON.stringify(places.map(({ id, address }) => [id, address]));

  // Keep latest places in a ref updated before the geocoding effect runs so callers passing
  // inline arrays with identical content do not retrigger requests and no JSON.parse cast is needed.
  const placesRef = useRef(places);
  useEffect(() => {
    placesRef.current = places;
  });

  useEffect(() => {
    if (!canGeocode || accessToken === null) {
      return undefined;
    }
    const controller = new AbortController();
    const resolved: Record<string, LocatedPlace> = {};
    const pendingByKey = new Map<string, PendingGeocode>();

    for (const { id, address } of placesRef.current) {
      const text = address?.trim() ?? '';
      if (text === '') {
        continue;
      }
      const key = `${language}:${text.toLowerCase()}`;
      const cached = readCached(key);
      if (cached !== undefined) {
        if (cached !== null) {
          resolved[id] = cached;
        }
        continue;
      }
      const existing = pendingByKey.get(key);
      if (existing !== undefined) {
        existing.ids.push(id);
      } else {
        pendingByKey.set(key, { key, text, ids: [id] });
      }
    }

    const queue = [...pendingByKey.values()];
    let remaining = queue.length;

    const publish = () => {
      if (!controller.signal.aborted) {
        setState({ places: { ...resolved }, isSettled: remaining === 0 });
      }
    };

    publish();
    if (queue.length === 0) {
      return () => {
        controller.abort();
      };
    }

    let cursor = 0;
    const token = accessToken;
    const isAborted = () => controller.signal.aborted;
    const workerCount = Math.min(MAX_CONCURRENT_REQUESTS, queue.length);

    function recordHit(item: PendingGeocode, hit: { lng: number; lat: number } | undefined): void {
      const place =
        hit !== undefined && isLocatedPlace({ lng: hit.lng, lat: hit.lat })
          ? { lng: hit.lng, lat: hit.lat }
          : null;
      remember(item.key, place);
      if (place !== null) {
        for (const id of item.ids) {
          resolved[id] = place;
        }
      }
    }

    async function runWorker(): Promise<void> {
      while (!isAborted()) {
        const item = queue[cursor];
        if (item === undefined) {
          return;
        }
        cursor += 1;

        try {
          const [hit] = await searchAddresses({
            query: item.text,
            accessToken: token,
            language,
            limit: 1,
            signal: controller.signal,
          });
          if (!isAborted()) {
            recordHit(item, hit);
          }
        } catch {
          // Failed lookups omit the pin rather than blocking the rest of the map.
        } finally {
          remaining -= 1;
          publish();
        }
      }
    }

    for (let index = 0; index < workerCount; index += 1) {
      void runWorker();
    }

    return () => {
      controller.abort();
    };
  }, [canGeocode, signature, accessToken, language]);

  return canGeocode ? state : EMPTY_GEOCODED_PLACES;
}
