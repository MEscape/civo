'use client';

import { useEffect, useRef, useState } from 'react';

const FEEDBACK_MS = 2000;

/** Clipboard refusal stays silent; feedback and its timer are owned by the mounted control. */
export function useCopyToClipboard(value: string) {
  const [isCopied, setIsCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      if (timer.current !== null) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
  }, []);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return;
    }
    if (!isMounted.current) {
      return;
    }
    setIsCopied(true);
    if (timer.current !== null) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => {
      timer.current = null;
      setIsCopied(false);
    }, FEEDBACK_MS);
  }

  return { isCopied, copy };
}
