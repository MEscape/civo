'use client';

import { useEffect, useState } from 'react';

import { searchAddresses } from '@lib/geocoding';
import type { GeocodeHit } from '@lib/geocoding';
import { isBlank } from '@lib/utils';

import { useCookieConsent } from './use-cookie-consent';

const DEBOUNCE_MS = 250;
const MIN_QUERY_LENGTH = 3;

interface AddressSearchOptions {
  readonly query: string;
  /** Without a token nothing is asked. */
  readonly accessToken: string | null;
  readonly language: string;
  /** Typing in a field that is not focused or open must not ask anything. */
  readonly isEnabled: boolean;
}

/**
 * Suggestions for an address while someone types: asked 250 ms after the last key, never for fewer
 * than three letters, only after external-media consent, and a newer question cancels the older one.
 * A failed request offers nothing, so the field stays a plain text field.
 */
export function useAddressSearch({
  query,
  accessToken,
  language,
  isEnabled,
}: AddressSearchOptions) {
  const [state, setState] = useState<{
    readonly requestKey: string;
    readonly hits: readonly GeocodeHit[];
  }>({ requestKey: '', hits: [] });
  const { canRenderExternalMaps } = useCookieConsent();
  const text = query.trim();
  const hasConsent = canRenderExternalMaps(!isBlank(accessToken));
  const canAsk = isEnabled && hasConsent && accessToken !== null && text.length >= MIN_QUERY_LENGTH;
  const requestKey = canAsk ? `${language}\0${accessToken}\0${text}` : '';

  useEffect(() => {
    if (!canAsk) {
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchAddresses({ query: text, accessToken, language, signal: controller.signal })
        .then((hits) => {
          if (!controller.signal.aborted) {
            setState({ requestKey, hits });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setState({ requestKey, hits: [] });
          }
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [canAsk, requestKey, text, accessToken, language]);

  return {
    hits: canAsk && state.requestKey === requestKey ? state.hits : [],
    /** Asked, and the answer for the current text and language has not arrived yet. */
    isSearching: canAsk && state.requestKey !== requestKey,
  };
}
