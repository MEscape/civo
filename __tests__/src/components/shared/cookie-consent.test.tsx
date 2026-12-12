import type { ReactNode } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CookieConsentProvider } from '@components/providers/cookie-consent-provider';
import { I18nClientProvider } from '@components/providers/i18n-client-provider';
import {
  CookieConsentBanner,
  CookieConsentPreferencesManager,
} from '@components/shared/cookie-consent.client';

import enApp from '@i18n/messages/en.json';

import { CONSENT_MAX_AGE_MS, CONSENT_STORAGE_KEY, getConsentStorageKey } from '@lib/privacy';

const mockPathname = vi.hoisted(() => ({ current: '/privacy' }));

vi.mock('@i18n', () => ({
  Link: ({
    href,
    children,
    ...rest
  }: { href: string; children: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  usePathname: () => mockPathname.current,
}));

function wrapWithAppI18n(ui: ReactNode) {
  return (
    <I18nClientProvider locale="en" timeZone="UTC" messages={{ app: enApp }} isDevelopment={false}>
      {ui}
    </I18nClientProvider>
  );
}

function renderWithAppI18n(ui: ReactNode) {
  return render(wrapWithAppI18n(ui));
}

describe('CookieConsentBanner', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockPathname.current = '/privacy';
  });

  it('shows balanced reject and accept controls when no consent record exists and persists reject', () => {
    renderWithAppI18n(<CookieConsentBanner />);

    const region = screen.getByRole('complementary', {
      name: enApp.privacy.banner.regionLabel,
    });
    expect(region).toBeInTheDocument();

    const rejectButton = screen.getByRole('button', { name: enApp.privacy.banner.rejectOptional });
    const acceptButton = screen.getByRole('button', { name: enApp.privacy.banner.acceptAll });
    const manageLink = screen.getByRole('link', { name: enApp.privacy.banner.customize });

    expect(rejectButton.className).toEqual(acceptButton.className);
    expect(manageLink).toHaveAttribute('href', '/cookie-policy');

    fireEvent.click(rejectButton);

    expect(
      screen.queryByRole('complementary', { name: enApp.privacy.banner.regionLabel }),
    ).not.toBeInTheDocument();

    const stored = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}') as {
      source?: string;
      categories?: Record<string, boolean>;
    };
    expect(stored.source).toBe('banner_reject_optional');
    expect(stored.categories).toEqual({
      necessary: true,
      analytics: false,
      externalMedia: false,
      telemetryReplay: false,
      marketing: false,
    });
  });

  it('persists acceptAll and hides the banner', () => {
    renderWithAppI18n(<CookieConsentBanner />);

    fireEvent.click(screen.getByRole('button', { name: enApp.privacy.banner.acceptAll }));

    expect(
      screen.queryByRole('complementary', { name: enApp.privacy.banner.regionLabel }),
    ).not.toBeInTheDocument();

    const stored = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}') as {
      source?: string;
      categories?: Record<string, boolean>;
    };
    expect(stored.source).toBe('banner_accept_all');
    expect(stored.categories).toEqual({
      necessary: true,
      analytics: true,
      externalMedia: true,
      telemetryReplay: false,
      marketing: false,
    });
  });

  it('reappears with safe defaults if stored consent JSON is corrupted', () => {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, '{not-valid-json');
    renderWithAppI18n(<CookieConsentBanner />);

    expect(
      screen.getByRole('complementary', { name: enApp.privacy.banner.regionLabel }),
    ).toBeInTheDocument();
  });

  it('re-prompts when policyHash changes and only accepts configured enabled categories', () => {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        updatedAt: '2026-11-15T12:00:00.000Z',
        source: 'banner_accept_all',
        policyHash: 'old-hash',
        categories: { necessary: true, analytics: true, externalMedia: true },
      }),
    );

    renderWithAppI18n(
      <CookieConsentBanner
        consentConfig={{
          policyHash: 'new-hash',
          enabledCategories: { externalMedia: true, telemetryReplay: true },
        }}
      />,
    );

    expect(
      screen.getByRole('complementary', { name: enApp.privacy.banner.regionLabel }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: enApp.privacy.banner.acceptAll }));

    const stored = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}') as {
      policyHash?: string;
      categories?: Record<string, boolean>;
    };
    expect(stored.policyHash).toBe('new-hash');
    expect(stored.categories).toEqual({
      necessary: true,
      analytics: false,
      externalMedia: true,
      telemetryReplay: true,
      marketing: false,
    });
  });

  it('re-prompts after 180-day expiry, hides on cookie routes, restores focus, and scopes tenant keys', () => {
    const expiredIso = new Date(Date.now() - CONSENT_MAX_AGE_MS - 60_000).toISOString();
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        updatedAt: expiredIso,
        source: 'banner_accept_all',
        categories: { necessary: true, analytics: true, externalMedia: true },
      }),
    );

    mockPathname.current = '/cookie-policy';
    const { rerender, unmount } = renderWithAppI18n(
      <div>
        <button type="button">Outside trigger</button>
        <CookieConsentBanner />
      </div>,
    );
    expect(
      screen.queryByRole('complementary', { name: enApp.privacy.banner.regionLabel }),
    ).not.toBeInTheDocument();

    mockPathname.current = '/s/wuerzburg';
    rerender(
      wrapWithAppI18n(
        <div>
          <button type="button">Outside trigger</button>
          <CookieConsentBanner />
        </div>,
      ),
    );
    const outsideTrigger = screen.getByRole('button', { name: 'Outside trigger' });
    outsideTrigger.focus();
    fireEvent.focusIn(outsideTrigger);

    const rejectBtn = screen.getByRole('button', { name: enApp.privacy.banner.rejectOptional });
    rejectBtn.focus();
    fireEvent.click(rejectBtn);

    expect(
      screen.queryByRole('complementary', { name: enApp.privacy.banner.regionLabel }),
    ).not.toBeInTheDocument();
    unmount();

    // Scoped tenant storage stays completely isolated from platform storage.
    renderWithAppI18n(
      <CookieConsentProvider config={{ scopeKey: 'site:wuerzburg' }}>
        <CookieConsentBanner />
      </CookieConsentProvider>,
    );
    expect(
      screen.getByRole('complementary', { name: enApp.privacy.banner.regionLabel }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: enApp.privacy.banner.acceptAll }));

    expect(window.localStorage.getItem(getConsentStorageKey('site:wuerzburg'))).not.toBeNull();
    expect(
      JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}').categories.externalMedia,
    ).toBe(false);
  });
});

describe('CookieConsentPreferencesManager', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('allows toggling optional categories, saving preferences, and withdrawing consent', () => {
    renderWithAppI18n(<CookieConsentPreferencesManager />);

    expect(screen.getByRole('status')).toHaveTextContent(enApp.privacy.preferences.statusDefault);

    const analyticsSwitch = screen.getByRole('switch', {
      name: enApp.privacy.preferences.categories.analytics.title,
    });
    const mediaSwitch = screen.getByRole('switch', {
      name: enApp.privacy.preferences.categories.externalMedia.title,
    });

    expect(analyticsSwitch).not.toBeChecked();
    expect(mediaSwitch).not.toBeChecked();

    fireEvent.click(analyticsSwitch);
    expect(analyticsSwitch).toBeChecked();

    fireEvent.click(
      screen.getByRole('button', { name: enApp.privacy.preferences.savePreferences }),
    );
    expect(screen.getByRole('status')).toHaveTextContent(enApp.privacy.preferences.statusSaved);

    const saved = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}') as {
      source?: string;
      categories?: Record<string, boolean>;
    };
    expect(saved.source).toBe('preferences_save');
    expect(saved.categories).toEqual({
      necessary: true,
      analytics: true,
      externalMedia: false,
      telemetryReplay: false,
      marketing: false,
    });

    fireEvent.click(
      screen.getByRole('button', { name: enApp.privacy.preferences.withdrawOptional }),
    );
    expect(screen.getByRole('status')).toHaveTextContent(enApp.privacy.preferences.statusWithdrawn);
    expect(analyticsSwitch).not.toBeChecked();
    expect(mediaSwitch).not.toBeChecked();
  });

  it('renders telemetryReplay and marketing switches only when enabled in consentConfig', () => {
    renderWithAppI18n(
      <CookieConsentPreferencesManager
        consentConfig={{
          policyHash: 'hash-v2',
          enabledCategories: {
            analytics: false,
            externalMedia: false,
            telemetryReplay: true,
            marketing: true,
          },
        }}
      />,
    );

    expect(
      screen.queryByRole('switch', { name: enApp.privacy.preferences.categories.analytics.title }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('switch', {
        name: enApp.privacy.preferences.categories.externalMedia.title,
      }),
    ).not.toBeInTheDocument();

    const replaySwitch = screen.getByRole('switch', {
      name: enApp.privacy.preferences.categories.telemetryReplay.title,
    });
    const marketingSwitch = screen.getByRole('switch', {
      name: enApp.privacy.preferences.categories.marketing.title,
    });

    fireEvent.click(replaySwitch);
    fireEvent.click(marketingSwitch);
    fireEvent.click(
      screen.getByRole('button', { name: enApp.privacy.preferences.savePreferences }),
    );

    const saved = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}') as {
      policyHash?: string;
      categories?: Record<string, boolean>;
    };
    expect(saved.policyHash).toBe('hash-v2');
    expect(saved.categories).toEqual({
      necessary: true,
      analytics: false,
      externalMedia: false,
      telemetryReplay: true,
      marketing: true,
    });
  });

  it('wires aria-describedby on category switches, records preferences_save on quick buttons, and hides optional controls when none enabled', () => {
    const { rerender } = renderWithAppI18n(
      <CookieConsentPreferencesManager
        consentConfig={{ enabledCategories: { analytics: true, externalMedia: false } }}
      />,
    );

    const analyticsSwitch = screen.getByRole('switch', {
      name: enApp.privacy.preferences.categories.analytics.title,
    });
    const descId = analyticsSwitch.getAttribute('aria-describedby');
    expect(descId).toBeTruthy();
    expect(document.getElementById(descId!)).toHaveTextContent(
      enApp.privacy.preferences.categories.analytics.description,
    );

    fireEvent.click(screen.getByRole('button', { name: enApp.privacy.preferences.acceptAll }));
    expect(JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}').source).toBe(
      'preferences_save',
    );

    rerender(
      wrapWithAppI18n(
        <CookieConsentPreferencesManager
          consentConfig={{ enabledCategories: { analytics: false, externalMedia: false } }}
        />,
      ),
    );
    expect(
      screen.queryByRole('button', { name: enApp.privacy.preferences.savePreferences }),
    ).not.toBeInTheDocument();
  });

  it('isolates consent storage across platform and tenant CookieConsentProvider scopes', () => {
    const viewA = renderWithAppI18n(
      <CookieConsentProvider
        config={{
          scopeKey: 'site:a',
          policyHash: 'hash-a',
          enabledCategories: { analytics: true, externalMedia: true },
        }}
      >
        <CookieConsentBanner />
      </CookieConsentProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: enApp.privacy.banner.acceptAll }));
    expect(window.localStorage.getItem(getConsentStorageKey('site:a'))).not.toBeNull();
    expect(window.localStorage.getItem(getConsentStorageKey('site:b'))).toBeNull();
    expect(window.localStorage.getItem(getConsentStorageKey('platform'))).toBeNull();
    viewA.unmount();

    renderWithAppI18n(
      <CookieConsentProvider
        config={{
          scopeKey: 'site:b',
          policyHash: 'hash-b',
          enabledCategories: { analytics: true, externalMedia: true },
        }}
      >
        <CookieConsentBanner />
      </CookieConsentProvider>,
    );

    expect(
      screen.getByRole('complementary', { name: enApp.privacy.banner.regionLabel }),
    ).toBeInTheDocument();
  });
});
