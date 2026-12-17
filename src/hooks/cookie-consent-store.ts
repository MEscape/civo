'use client';

import { createContext } from 'react';

import { parseConsentRecord, serializeConsentRecord, type ConsentRecord } from '@lib/privacy';

export const CONSENT_EVENT_NAME = 'civo:consent-changed';

export interface CookieConsentEnabledCategories {
  readonly externalMedia?: boolean;
  readonly analytics?: boolean;
  readonly telemetryReplay?: boolean;
  readonly marketing?: boolean;
}

export interface CookieConsentConfig {
  readonly scopeKey?: string | undefined;
  readonly policyHash?: string | undefined;
  readonly enabledCategories?: CookieConsentEnabledCategories | undefined;
}

export const CookieConsentContext = createContext<CookieConsentConfig | undefined>(undefined);

/** Subscribes to same-tab custom consent events and cross-tab `storage` updates for one key. */
export function subscribeToConsentStore(storageKey: string, onStoreChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === storageKey) {
      onStoreChange();
    }
  };
  const handleCustomEvent = (event: Event) => {
    const detailKey =
      event instanceof CustomEvent && typeof event.detail === 'string' ? event.detail : undefined;
    if (detailKey === undefined || detailKey === storageKey) {
      onStoreChange();
    }
  };

  window.addEventListener(CONSENT_EVENT_NAME, handleCustomEvent);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(CONSENT_EVENT_NAME, handleCustomEvent);
    window.removeEventListener('storage', handleStorage);
  };
}

/** Reads the raw `localStorage` entry if present, valid, un-expired, and matching `policyHash`. */
export function getClientConsentSnapshot(storageKey: string, policyHash?: string): string | null {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw === null) {
      return null;
    }
    return parseConsentRecord(raw, { expectedPolicyHash: policyHash, nowMs: Date.now() }) === null
      ? null
      : raw;
  } catch {
    return null;
  }
}

export function getServerConsentSnapshot(): string | null | undefined {
  return undefined;
}

/** Persists a serialized consent record under `storageKey`; returns whether `localStorage` succeeded. */
export function writeStoredConsent(storageKey: string, record: ConsentRecord): boolean {
  let persisted = false;
  try {
    window.localStorage.setItem(storageKey, serializeConsentRecord(record));
    persisted = true;
  } catch {
    persisted = false;
  }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT_NAME, { detail: storageKey }));
  return persisted;
}
