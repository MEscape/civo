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

interface ScopedFallback {
  readonly scope: string;
  readonly record: ConsentRecord;
}

interface ScopedDraft {
  readonly scope: string;
  readonly rawStored: string | null | undefined;
  readonly override: Partial<OptionalConsentCategories>;
}

interface ScopedFeedback {
  readonly scope: string;
  readonly kind: ConsentFeedbackKind;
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

function maskToEnabled(
  categories: OptionalConsentCategories,
  enabled: OptionalConsentCategories,
): OptionalConsentCategories {
  return {
    analytics: enabled.analytics && categories.analytics,
    externalMedia: enabled.externalMedia && categories.externalMedia,
    telemetryReplay: enabled.telemetryReplay && categories.telemetryReplay,
    marketing: enabled.marketing && categories.marketing,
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

function resolveConsentScope(
  config: CookieConsentConfig | undefined,
  contextConfig: CookieConsentConfig | undefined,
) {
  const storageKey = getConsentStorageKey(config?.scopeKey ?? contextConfig?.scopeKey);
  const policyHash = config?.policyHash ?? contextConfig?.policyHash;
  const enabledCategories = resolveEnabledCategories(
    config?.enabledCategories ?? contextConfig?.enabledCategories,
  );
  return {
    storageKey,
    policyHash,
    enabledCategories,
    scope: `${storageKey}\0${policyHash ?? ''}`,
  };
}

function readScopedState(input: {
  readonly scope: string;
  readonly rawStored: string | null | undefined;
  readonly parsedStored: ConsentRecord | null;
  readonly fallbackState: ScopedFallback | null;
  readonly draftState: ScopedDraft | null;
  readonly feedbackState: ScopedFeedback | null;
}) {
  const { scope, rawStored, parsedStored, fallbackState, draftState, feedbackState } = input;
  const activeFallback = fallbackState?.scope === scope ? fallbackState.record : null;
  const record = parsedStored ?? activeFallback;
  const baseCategories = resolveBaseCategories(record);
  const activeDraftOverride =
    draftState?.scope === scope && draftState.rawStored === rawStored ? draftState.override : null;
  return {
    record,
    baseCategories,
    drafts: resolveDraftCategories(baseCategories, activeDraftOverride),
    feedback: feedbackState?.scope === scope ? feedbackState.kind : 'none',
    activeRecord: record ?? createDefaultConsentRecord(''),
  };
}

/**
 * Manages browser privacy consent state, persistent scoped `localStorage` synchronization,
 * policy-hash and TTL invalidation, optional category drafts, and withdrawal flows.
 */
export function useCookieConsent(config?: CookieConsentConfig) {
  const contextConfig = useContext(CookieConsentContext);
  const { storageKey, policyHash, enabledCategories, scope } = resolveConsentScope(
    config,
    contextConfig,
  );

  const subscribe = (onStoreChange: () => void) =>
    subscribeToConsentStore(storageKey, onStoreChange);
  const getSnapshot = () => getClientConsentSnapshot(storageKey, policyHash);

  const rawStored = useSyncExternalStore(subscribe, getSnapshot, getServerConsentSnapshot);
  const [fallbackState, setFallbackState] = useState<ScopedFallback | null>(null);
  const [draftState, setDraftState] = useState<ScopedDraft | null>(null);
  const [feedbackState, setFeedbackState] = useState<ScopedFeedback | null>(null);

  const hasLoaded = rawStored !== undefined;

  const parsedStored =
    rawStored === undefined || rawStored === null
      ? null
      : parseConsentRecord(rawStored, { expectedPolicyHash: policyHash });

  const { record, baseCategories, drafts, feedback, activeRecord } = readScopedState({
    scope,
    rawStored,
    parsedStored,
    fallbackState,
    draftState,
    feedbackState,
  });

  function updateDraft(field: keyof OptionalConsentCategories, value: boolean) {
    setDraftState((current) => {
      const previous =
        current?.scope === scope && current.rawStored === rawStored ? current.override : {};
      return {
        scope,
        rawStored,
        override: { ...previous, [field]: value },
      };
    });
  }

  function commit(
    categories: OptionalConsentCategories,
    source: ConsentDecisionSource,
    kind: ConsentFeedbackKind,
  ) {
    const next = buildConsentRecord(maskToEnabled(categories, enabledCategories), source, {
      updatedAt: new Date().toISOString(),
      policyHash,
    });
    const persisted = writeStoredConsent(storageKey, next);
    setFallbackState(persisted ? null : { scope, record: next });
    setDraftState(null);
    setFeedbackState({ scope, kind });
  }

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
      commit(drafts, 'preferences_save', 'saved');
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
