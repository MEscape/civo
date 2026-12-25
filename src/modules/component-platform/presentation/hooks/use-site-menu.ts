'use client';

import { useEffect, useRef } from 'react';

/**
 * Keyboard and navigation dismissal for the native `<details>` mobile menu:
 * Escape closes the disclosure and returns focus to the toggle button, and
 * following a link closes the drawer after client-side navigation.
 */
export function useSiteMenu() {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const summaryRef = useRef<HTMLElement>(null);

  const close = () => {
    if (detailsRef.current !== null) {
      detailsRef.current.open = false;
    }
  };

  useEffect(() => {
    const details = detailsRef.current;
    if (details === null) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && details.open) {
        event.preventDefault();
        details.open = false;
        summaryRef.current?.focus();
      }
    };
    details.addEventListener('keydown', onKeyDown);
    return () => {
      details.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return { detailsRef, summaryRef, close };
}
