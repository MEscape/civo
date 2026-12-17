'use client';

import { useEffect } from 'react';
import type { RefObject } from 'react';

/**
 * Asks the browser to confirm before the tab closes or reloads while `isActive` (for instance,
 * unsaved changes). Pass `bypassRef` when an explicit in-app confirmation has already approved
 * leaving so the visitor is never prompted twice.
 */
export function useBeforeUnloadGuard(isActive: boolean, bypassRef?: RefObject<boolean>): void {
  useEffect(() => {
    if (!isActive) {
      return undefined;
    }

    function handleBeforeUnload(event: BeforeUnloadEvent): void {
      if (bypassRef?.current === true) {
        return;
      }
      event.preventDefault();
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isActive, bypassRef]);
}
