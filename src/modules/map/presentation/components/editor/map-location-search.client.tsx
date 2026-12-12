'use client';

import { useState } from 'react';

import { AutocompleteField } from '@components/shared/select-field';
import { Button } from '@components/ui/button';

import { useAddressSearch } from '@hooks/use-address-search';
import { useCookieConsent } from '@hooks/use-cookie-consent';

import { useLocale, useTranslations } from '@i18n/client';

import { isBlank } from '@lib/utils';

interface MapLocationSearchProps {
  readonly id: string;
  /** The map tiles' token, which also finds addresses. */
  readonly accessToken: string;
  readonly disabled?: boolean | undefined;
  readonly onPick: (place: {
    readonly label: string;
    readonly lng: number;
    readonly lat: number;
  }) => void;
}

/**
 * Finds a place by its address, the way a booking location is found, and hands it over as a new
 * location: nobody should have to look up a town hall's longitude. External geocoding stays gated
 * behind browser external-media consent (TDDDG § 25).
 */
export function MapLocationSearch({ id, accessToken, disabled, onPick }: MapLocationSearchProps) {
  const t = useTranslations('map');
  const app = useTranslations('app');
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const { canRenderExternalMaps, allowExternalMedia } = useCookieConsent();
  const hasToken = !isBlank(accessToken);
  const hasConsent = canRenderExternalMaps(hasToken);
  const { hits, isSearching } = useAddressSearch({
    query,
    accessToken,
    language: locale,
    isEnabled: hasConsent,
  });
  return (
    <div className="space-y-2">
      <AutocompleteField
        id={id}
        label={t('management.searchAddress')}
        hint={t('management.searchAddressHint')}
        value={query}
        onValueChange={setQuery}
        onPick={(option) => {
          const hit = hits.find((candidate) => candidate.label === option.value);
          if (hit !== undefined) {
            onPick(hit);
            setQuery('');
          }
        }}
        options={hits.map((hit) => ({ value: hit.label }))}
        isSearching={isSearching}
        searchingLabel={app('autocomplete.searching')}
        // The browser's own address book would cover these suggestions.
        autoComplete="off"
        disabled={disabled === true || !hasConsent}
      />
      {hasToken && !hasConsent && disabled !== true && (
        <div
          role="region"
          aria-label={app('privacy.externalMapPrompt.title')}
          className="flex flex-wrap items-center justify-between gap-2 rounded-token border border-border bg-surface p-3 text-xs text-copy-muted"
        >
          <span>{app('privacy.externalMapPrompt.description')}</span>
          <Button type="button" variant="outline" size="sm" onClick={allowExternalMedia}>
            {app('privacy.externalMapPrompt.enable')}
          </Button>
        </div>
      )}
    </div>
  );
}
