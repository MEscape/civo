'use client';

import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

import { DataPanel, DataPanelBody, DataPanelFooter } from '@components/shared/data-panel';
import { Badge } from '@components/ui/badge';
import { Button } from '@components/ui/button';
import { Label } from '@components/ui/input';
import { Switch } from '@components/ui/switch';

import {
  type ConsentFeedbackKind,
  type CookieConsentConfig,
  useCookieConsent,
} from '@hooks/use-cookie-consent';

import { Link, usePathname } from '@i18n';

import { useTranslations } from '@i18n/client';

type StatusKey =
  | 'preferences.statusSaved'
  | 'preferences.statusWithdrawn'
  | 'preferences.statusCustom'
  | 'preferences.statusDefault';

function resolveStatusKey(hasExplicitDecision: boolean, feedback: ConsentFeedbackKind): StatusKey {
  if (feedback === 'saved') {
    return 'preferences.statusSaved';
  }
  if (feedback === 'withdrawn') {
    return 'preferences.statusWithdrawn';
  }
  return hasExplicitDecision ? 'preferences.statusCustom' : 'preferences.statusDefault';
}

function ConsentCategoryRow({
  id,
  title,
  description,
  control,
}: {
  readonly id?: string;
  readonly title: string;
  readonly description: string;
  readonly control: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-token border border-border bg-surface p-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        {id === undefined ? (
          <p className="text-sm font-medium text-copy">{title}</p>
        ) : (
          <Label htmlFor={id} className="text-sm font-medium text-copy">
            {title}
          </Label>
        )}
        <p
          id={id === undefined ? undefined : `${id}-description`}
          className="text-sm text-copy-muted"
        >
          {description}
        </p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

const COOKIE_ROUTE_PATTERN = /^\/s\/[^/]+\/(?:cookies|cookie-policy)$/;

function isCookiePolicyPath(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return (
    normalized === '/cookies' ||
    normalized === '/cookie-policy' ||
    COOKIE_ROUTE_PATTERN.test(normalized)
  );
}

export interface CookieConsentBannerProps {
  readonly preferencesHref?: string | undefined;
  readonly consentConfig?: CookieConsentConfig | undefined;
}

/**
 * First-layer privacy/cookie consent banner with balanced Reject/Accept actions and a direct link
 * to granular preferences. Renders only after client storage hydration and only when at least one
 * optional category is enabled.
 */
export function CookieConsentBanner({
  preferencesHref = '/cookie-policy',
  consentConfig,
}: CookieConsentBannerProps) {
  const t = useTranslations('app.privacy');
  const pathname = usePathname();
  const bannerRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const { hasLoaded, hasExplicitDecision, enabledCategories, acceptAll, rejectOptional } =
    useCookieConsent(consentConfig);

  const hasOptionalCategories =
    enabledCategories.analytics ||
    enabledCategories.externalMedia ||
    enabledCategories.telemetryReplay ||
    enabledCategories.marketing;

  const isVisible =
    hasLoaded && hasOptionalCategories && !hasExplicitDecision && !isCookiePolicyPath(pathname);

  useEffect(() => {
    if (!isVisible) {
      return undefined;
    }
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && bannerRef.current?.contains(target) === false) {
        previousFocusRef.current = target;
      }
    };
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [isVisible]);

  if (!isVisible) {
    return null;
  }

  const dismissWith = (action: () => void) => {
    const focusedInside = bannerRef.current?.contains(document.activeElement) === true;
    const returnTarget = previousFocusRef.current;
    action();
    if (focusedInside && returnTarget?.isConnected) {
      queueMicrotask(() => {
        returnTarget.focus();
      });
    }
  };

  return (
    <aside
      ref={bannerRef}
      aria-label={t('banner.regionLabel')}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-surface/95 p-4 shadow-lg backdrop-blur"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-copy">{t('banner.title')}</p>
          <p className="text-sm text-copy-muted">{t('banner.description')}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              dismissWith(() => {
                rejectOptional();
              });
            }}
          >
            {t('banner.rejectOptional')}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              dismissWith(() => {
                acceptAll();
              });
            }}
          >
            {t('banner.acceptAll')}
          </Button>
          <Link
            href={preferencesHref}
            className="inline-flex h-9 items-center justify-center rounded-token px-3 text-sm font-medium text-primary-copy underline underline-offset-4 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {t('banner.customize')}
          </Link>
        </div>
      </div>
    </aside>
  );
}

interface OptionalCategoryRow {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly checked: boolean;
  readonly onChange: (next: boolean) => void;
}

function buildOptionalRows(
  idPrefix: string,
  consent: ReturnType<typeof useCookieConsent>,
  t: ReturnType<typeof useTranslations<'app.privacy'>>,
): readonly OptionalCategoryRow[] {
  const descriptors = [
    {
      key: 'analytics',
      enabled: consent.enabledCategories.analytics,
      titleKey: 'preferences.categories.analytics.title',
      descriptionKey: 'preferences.categories.analytics.description',
      checked: consent.analyticsDraft,
      onChange: consent.setAnalyticsDraft,
    },
    {
      key: 'externalMedia',
      enabled: consent.enabledCategories.externalMedia,
      titleKey: 'preferences.categories.externalMedia.title',
      descriptionKey: 'preferences.categories.externalMedia.description',
      checked: consent.externalMediaDraft,
      onChange: consent.setExternalMediaDraft,
    },
    {
      key: 'telemetryReplay',
      enabled: consent.enabledCategories.telemetryReplay,
      titleKey: 'preferences.categories.telemetryReplay.title',
      descriptionKey: 'preferences.categories.telemetryReplay.description',
      checked: consent.telemetryReplayDraft,
      onChange: consent.setTelemetryReplayDraft,
    },
    {
      key: 'marketing',
      enabled: consent.enabledCategories.marketing,
      titleKey: 'preferences.categories.marketing.title',
      descriptionKey: 'preferences.categories.marketing.description',
      checked: consent.marketingDraft,
      onChange: consent.setMarketingDraft,
    },
  ] as const;

  return descriptors
    .filter((item) => item.enabled)
    .map((item) => ({
      id: `${idPrefix}-${item.key}`,
      title: t(item.titleKey),
      description: t(item.descriptionKey),
      checked: item.checked,
      onChange: item.onChange,
    }));
}

export interface CookieConsentPreferencesManagerProps {
  readonly consentConfig?: CookieConsentConfig | undefined;
}

/**
 * Second-layer interactive privacy preference center allowing visitors to inspect active storage
 * categories, save granular choices, or withdraw optional consent at any time.
 */
export function CookieConsentPreferencesManager({
  consentConfig,
}: CookieConsentPreferencesManagerProps) {
  const t = useTranslations('app.privacy');
  const idPrefix = useId();
  const consent = useCookieConsent(consentConfig);
  const statusKey = resolveStatusKey(consent.hasExplicitDecision, consent.feedback);
  const optionalRows = buildOptionalRows(idPrefix, consent, t);

  return (
    <DataPanel title={t('preferences.title')} description={t('preferences.description')}>
      <DataPanelBody>
        <ConsentCategoryRow
          title={t('preferences.categories.necessary.title')}
          description={t('preferences.categories.necessary.description')}
          control={<Badge variant="secondary">{t('preferences.alwaysActiveBadge')}</Badge>}
        />
        {optionalRows.map((row) => (
          <ConsentCategoryRow
            key={row.id}
            id={row.id}
            title={row.title}
            description={row.description}
            control={
              <Switch
                id={row.id}
                aria-describedby={`${row.id}-description`}
                checked={row.checked}
                onCheckedChange={row.onChange}
              />
            }
          />
        ))}
      </DataPanelBody>
      <DataPanelFooter status={<span className="text-copy-muted">{t(statusKey)}</span>}>
        {optionalRows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                consent.rejectOptional('preferences_save');
              }}
            >
              {t('preferences.rejectOptional')}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                consent.acceptAll('preferences_save');
              }}
            >
              {t('preferences.acceptAll')}
            </Button>
            <Button type="button" variant="outline" onClick={consent.withdrawOptional}>
              {t('preferences.withdrawOptional')}
            </Button>
            <Button type="button" onClick={consent.saveDraft}>
              {t('preferences.savePreferences')}
            </Button>
          </div>
        )}
      </DataPanelFooter>
    </DataPanel>
  );
}
