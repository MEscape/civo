'use client';

import { useEffect, useRef } from 'react';

import { useRouter } from '@i18n';

/** Window focus and visibility commonly fire together; coalesce their reads. */
const MIN_INTERVAL_MS = 1_000;

/**
 * Re-reads the page when its tab becomes visible or its window gains focus, so a screen left open
 * while someone edited, published or booked elsewhere is current when they return.
 */
export function useRefreshOnFocus() {
  const router = useRouter();
  const lastRead = useRef(0);

  useEffect(() => {
    // The page was just read; use monotonic clock so wall-clock jumps do not stall refreshes.
    lastRead.current = performance.now();

    function handleVisibility() {
      const now = performance.now();
      if (document.visibilityState !== 'visible' || now - lastRead.current < MIN_INTERVAL_MS) {
        return;
      }
      lastRead.current = now;
      router.refresh();
    }

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, [router]);
}
