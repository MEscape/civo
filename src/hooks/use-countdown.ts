'use client';

import { useCallback, useEffect, useState } from 'react';

import { MS_PER_SECOND } from '@lib/utils';

function normalizeSeconds(seconds: number): number {
  return Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
}

/**
 * A countdown in whole seconds, for a button that may be pressed again only
 * after a wait ("send again in 42s"). `restart` starts it over; it stops at 0.
 */
export function useCountdown(initialSeconds: number): {
  readonly secondsLeft: number;
  readonly restart: () => void;
} {
  const normalizedInitial = normalizeSeconds(initialSeconds);
  const [secondsLeft, setSecondsLeft] = useState(normalizedInitial);

  useEffect(() => {
    if (secondsLeft <= 0) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setSecondsLeft((current) => Math.max(0, current - 1));
    }, MS_PER_SECOND);
    return () => {
      clearTimeout(timer);
    };
  }, [secondsLeft]);

  const restart = useCallback(() => {
    setSecondsLeft(normalizedInitial);
  }, [normalizedInitial]);

  return { secondsLeft, restart };
}
