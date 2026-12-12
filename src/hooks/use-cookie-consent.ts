'use client';

import { useContext, useState, useSyncExternalStore } from 'react';

import {
  DEFAULT_CONSENT_CATEGORIES,
  buildConsentRecord,
  canLoadExternalMaps,
  createDefaultConsentRecord,
  getConsentStorageKey,
  parseConsentRecord,
  type ConsentDecisionSource,
  type ConsentRecord,
} from '@lib/privacy';

import {
  CookieConsentContext,
  getClientConsentSnapshot,
  getServerConsentSnapshot,
  subscribeToConsentStore,
  writeStoredConsent,
  type CookieConsentConfig,
  type CookieConsentEnabledCategories,
} from './cookie-consent-store';

export type { CookieConsentConfig, CookieConsentEnabledCategories };

export type ConsentFeedbackKind = 'none' | 'saved' | 'withdrawn';

interface OptionalConsentCategories {
  readonly externalMedia: boolean;
  readonly analytics: boolean;
  readonly telemetryReplay: boolean;
  readonly marketing: boolean;
}

const ALL_REJECTED: OptionalConsentCategories = {
  analytics: false,
  externalMedia: false,
  telemetryReplay: false,
  marketing: false,
};

const DEFAULT_ENABLED_CATEGORIES: OptionalConsentCategories = {
  analytics: true,
  externalMedia: true,
  telemetryReplay: false,
  marketing: false,
};

function resolveEnabledCategories(
  enabled?: CookieConsentEnabledCategories,
): OptionalConsentCategories {
  if (enabled === undefined) {
    return DEFAULT_ENABLED_CATEGORIES;
  }
  return {
    analytics: enabled.analytics === true,
    externalMedia: enabled.externalMedia === true,
    telemetryReplay: enabled.telemetryReplay === true,
    marketing: enabled.marketing === true,
  };
}

function resolveBaseCategories(record: ConsentRecord | null): OptionalConsentCategories {
  const categories = record?.categories ?? DEFAULT_CONSENT_CATEGORIES;
  return {
    analytics: categories.analytics,
    externalMedia: categories.externalMedia,
    telemetryReplay: categories.telemetryReplay,
    marketing: categories.marketing,
  };
}

function resolveDraftCategories(
  base: OptionalConsentCategories,
  override: Partial<OptionalConsentCategories> | null,
): OptionalConsentCategories {
  return {
    analytics: override?.analytics ?? base.analytics,
    externalMedia: override?.externalMedia ?? base.externalMedia,
    telemetryReplay: override?.telemetryReplay ?? base.telemetryReplay,
    marketing: override?.marketing ?? base.marketing,
  };
}

interface FallbackState {
  readonly storageKey: string;
  readonly policyHash: string | undefined;
  readonly record: ConsentRecord;
}

function resolveEffectiveConfig(
  config: CookieConsentConfig | undefined,
  contextConfig: CookieConsentConfig | undefined,
) {
  return {
    storageKey: getConsentStorageKey(config?.scopeKey ?? contextConfig?.scopeKey),
    policyHash: config?.policyHash ?? contextConfig?.policyHash,
    rawEnabled: config?.enabledCategories ?? contextConfig?.enabledCategories,
  };
}

function resolveActiveFallback(
  fallbackState: FallbackState | null,
  storageKey: string,
  policyHash: string | undefined,
): ConsentRecord | null {
  if (fallbackState?.storageKey !== storageKey || fallbackState.policyHash !== policyHash) {
    return null;
  }
  return fallbackState.record;
}

/**
 * Manages browser privacy consent state, persistent scoped `localStorage` synchronization,
 * policy-hash and TTL invalidation, optional category drafts, and withdrawal flows.
 */
export function useCookieConsent(config?: CookieConsentConfig) {
  const contextConfig = useContext(CookieConsentContext);
  const { storageKey, policyHash, rawEnabled } = resolveEffectiveConfig(config, contextConfig);

  const rawStored = useSyncExternalStore(
    (onStoreChange: () => void) => subscribeToConsentStore(storageKey, onStoreChange),
    () => getClientConsentSnapshot(storageKey, policyHash),
    getServerConsentSnapshot,
  );
  const [fallbackState, setFallbackState] = useState<FallbackState | null>(null);
  const [draftOverride, setDraftOverride] = useState<Partial<OptionalConsentCategories> | null>(
    null,
  );
  const [feedback, setFeedback] = useState<ConsentFeedbackKind>('none');

  const enabledCategories = resolveEnabledCategories(rawEnabled);
  const hasLoaded = rawStored !== undefined;
  const parsedStored =
    rawStored === undefined
      ? null
      : parseConsentRecord(rawStored, { expectedPolicyHash: policyHash });
  const record = parsedStored ?? resolveActiveFallback(fallbackState, storageKey, policyHash);
  const baseCategories = resolveBaseCategories(record);
  const drafts = resolveDraftCategories(baseCategories, draftOverride);

  function updateDraft(field: keyof OptionalConsentCategories, value: boolean) {
    setDraftOverride((current) => ({ ...current, [field]: value }));
  }

  function commit(
    categories: OptionalConsentCategories,
    source: ConsentDecisionSource,
    kind: ConsentFeedbackKind,
  ) {
    const next = buildConsentRecord(categories, source, {
      updatedAt: new Date().toISOString(),
      policyHash,
    });
    const persisted = writeStoredConsent(storageKey, next);
    setFallbackState(persisted ? null : { storageKey, policyHash, record: next });
    setDraftOverride(null);
    setFeedback(kind);
  }

  const activeRecord = record ?? createDefaultConsentRecord('');

  return {
    hasLoaded,
    hasExplicitDecision: record !== null,
    activeRecord,
    enabledCategories,
    analyticsDraft: drafts.analytics,
    externalMediaDraft: drafts.externalMedia,
    telemetryReplayDraft: drafts.telemetryReplay,
    marketingDraft: drafts.marketing,
    feedback,
    setAnalyticsDraft: (value: boolean) => {
      updateDraft('analytics', value);
    },
    setExternalMediaDraft: (value: boolean) => {
      updateDraft('externalMedia', value);
    },
    setTelemetryReplayDraft: (value: boolean) => {
      updateDraft('telemetryReplay', value);
    },
    setMarketingDraft: (value: boolean) => {
      updateDraft('marketing', value);
    },
    acceptAll: (source: ConsentDecisionSource = 'banner_accept_all') => {
      commit(enabledCategories, source, 'saved');
    },
    rejectOptional: (source: ConsentDecisionSource = 'banner_reject_optional') => {
      commit(ALL_REJECTED, source, 'saved');
    },
    saveDraft: () => {
      commit(
        {
          analytics: enabledCategories.analytics && drafts.analytics,
          externalMedia: enabledCategories.externalMedia && drafts.externalMedia,
          telemetryReplay: enabledCategories.telemetryReplay && drafts.telemetryReplay,
          marketing: enabledCategories.marketing && drafts.marketing,
        },
        'preferences_save',
        'saved',
      );
    },
    withdrawOptional: () => {
      commit(ALL_REJECTED, 'preferences_save', 'withdrawn');
    },
    allowExternalMedia: () => {
      commit({ ...baseCategories, externalMedia: true }, 'preferences_save', 'saved');
    },
    canRenderExternalMaps: (externalMapsConfigured: boolean) =>
      canLoadExternalMaps({
        consent: activeRecord,
        enabled: externalMapsConfigured,
      }),
  };
}
