'use client';

import type { ReactNode } from 'react';

import { CookieConsentContext, type CookieConsentConfig } from '@hooks/cookie-consent-store';

export interface CookieConsentProviderProps {
  readonly config: CookieConsentConfig;
  readonly children: ReactNode;
}

/** Supplies tenant/platform consent scope, policy hash, and active categories to client descendants. */
export function CookieConsentProvider({ config, children }: CookieConsentProviderProps) {
  return <CookieConsentContext value={config}>{children}</CookieConsentContext>;
}
