import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CookieConsentProvider } from '@components/providers/cookie-consent-provider';
import { I18nClientProvider } from '@components/providers/i18n-client-provider';
import { PointMap } from '@components/shared/point-map';

import enApp from '@i18n/messages/en.json';

import { getConsentStorageKey } from '@lib/privacy';

const usePointMapMock = vi.hoisted(() =>
  vi.fn(() => ({
    mount: vi.fn(),
    synchronize: vi.fn(),
    isFailed: false,
    loadingLabel: 'Loading map',
    unavailableLabel: 'Map unavailable',
  })),
);

vi.mock('@hooks/use-point-map', () => ({ usePointMap: usePointMapMock }));
vi.mock('@components/shared/map-canvas', () => ({
  MapCanvas: () => <div data-testid="point-map-canvas" />,
}));

describe('PointMap', () => {
  beforeEach(() => {
    window.localStorage.clear();
    usePointMapMock.mockClear();
  });

  it('gates Mapbox canvas behind external-media consent and unlocks on click', () => {
    render(
      <I18nClientProvider
        locale="en"
        timeZone="UTC"
        messages={{ app: enApp }}
        isDevelopment={false}
      >
        <CookieConsentProvider config={{ scopeKey: 'site:test-city' }}>
          <PointMap
            tiles={{ accessToken: 'pk.test', styleUrl: 'mapbox://styles/mapbox/light-v11' }}
            points={[]}
          />
        </CookieConsentProvider>
      </I18nClientProvider>,
    );

    expect(screen.queryByTestId('point-map-canvas')).not.toBeInTheDocument();
    expect(usePointMapMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: enApp.privacy.externalMapPrompt.enable }));

    expect(usePointMapMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('point-map-canvas')).toBeInTheDocument();
    expect(window.localStorage.getItem(getConsentStorageKey('site:test-city'))).not.toBeNull();
  });
});
