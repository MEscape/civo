import { toActorId, toTenantId } from '@modules/auth';
import { toLegalProfileId, toWebsiteId } from '@modules/legal/domain/models/ids';
import type { PageLegalCapabilities } from '@modules/legal/domain/models/legal-evaluation';
import {
  buildDefaultLegalProfile,
  type LegalProfile,
  type LegalProfileDraft,
} from '@modules/legal/domain/models/legal-profile';
import type { LegalAccess } from '@modules/legal/domain/ports/legal-access.port';
import type { LegalAuditLog, LegalEvent } from '@modules/legal/domain/ports/legal-audit-log.port';
import type { LegalProfileRepository } from '@modules/legal/domain/ports/legal-profile.repository';
import type { WebsitePageLegalSource } from '@modules/legal/domain/ports/website-page-legal-source.port';

import { forbiddenError } from '@lib/errors';
import type { RateLimiter } from '@lib/rate-limit';
import { errAsync, okAsync } from '@lib/result';

export const TEST_WEBSITE_ID = toWebsiteId('site-legal-1');
export const TEST_TENANT_ID = toTenantId('tenant-legal-1');
export const TEST_ACTOR_ID = toActorId('actor-legal-1');

export const TEST_MUNICIPAL_LEGAL_PROFILE: LegalProfileDraft = {
  organizationName: 'Stadt Testburg',
  legalForm: 'Körperschaft des öffentlichen Rechts',
  streetAddress: 'Rathausplatz 2',
  postalCode: '97070',
  city: 'Testburg',
  country: 'DE',
  bundesland: 'DE-BY',
  entityKind: 'public_body',
  representatives: 'Oberbürgermeister Martin Test',
  email: 'info@stadt.testburg.de',
  phone: '+49 931 37-0',
  fax: '+49 931 37-3373',
  websiteUrl: 'https://www.testburg.example',
  registerCourt: null,
  registerNumber: null,
  vatId: 'DE 134187699',
  supervisoryAuthorityOverride: 'Regierung von Unterfranken (Rechtsaufsicht)',
  contentResponsibleName: 'Christian Weiß',
  contentResponsibleAddress: 'Rathausplatz 2, 97070 Testburg',
  dpoName: 'Behördlicher Datenschutzbeauftragter',
  dpoEmail: 'datenschutz@stadt.testburg.de',
  dpoPhone: '+49 931 37-2629',
  dpoAddress: 'Rathausplatz 2, 97070 Testburg',
  accessibilityStatus: 'partially_compliant',
  accessibilityMethod: 'self_assessment',
  accessibilityStatementDate: '2025-05-01',
  accessibilityReviewDate: '2025-05-01',
  nonAccessibleItems: null,
  accessibilityFeedbackName: 'Fachstelle Barrierefreiheit',
  accessibilityFeedbackEmail: 'inklusion@stadt.testburg.de',
  accessibilityFeedbackPhone: '+49 931 37-2462',
  accessibilityFeedbackAddress: 'Rathausplatz 2, 97070 Testburg',
  accessibilityFeedbackUrl: 'https://www.testburg.example/barriere-melden',
  externalMapsEnabled: false,
  analyticsEnabled: false,
  analyticsProvider: null,
  sessionReplayEnabled: false,
  marketingPixelsEnabled: false,
  customProcessors: [],
};

export function makeStoredLegalProfile(overrides?: Partial<LegalProfile>): LegalProfile {
  return {
    ...buildDefaultLegalProfile({
      websiteId: TEST_WEBSITE_ID,
      tenantId: TEST_TENANT_ID,
      hints: { websiteName: 'Stadt Testburg' },
      fallbackId: toLegalProfileId('00000000-0000-4000-8000-000000000001'),
      updatedAt: new Date('2026-06-01T12:00:00.000Z'),
    }),
    ...overrides,
  };
}

export function makeLegalAccess(allowed = true): LegalAccess {
  return {
    authorizeWebsite: () =>
      allowed
        ? okAsync({
            websiteId: TEST_WEBSITE_ID,
            tenantId: TEST_TENANT_ID,
            actorId: TEST_ACTOR_ID,
          })
        : errAsync(forbiddenError('auth.forbidden', 'Access denied')),
  };
}

export function makeProfileRepository(initial: LegalProfile | null = null) {
  let stored = initial;
  const repo: LegalProfileRepository & { current: () => LegalProfile | null } = {
    current: () => stored,
    findByWebsiteId: (websiteId, tenantId) =>
      okAsync(
        stored !== null && stored.websiteId === websiteId && stored.tenantId === tenantId
          ? stored
          : null,
      ),
    upsert: (websiteId, tenantId, draft: LegalProfileDraft) => {
      stored = {
        ...draft,
        id: stored?.id ?? toLegalProfileId('00000000-0000-4000-8000-000000000099'),
        websiteId,
        tenantId,
        updatedAt: new Date('2026-06-02T12:00:00.000Z'),
      };
      return okAsync(stored);
    },
  };
  return repo;
}

export function makePageLegalSource(
  pages: readonly PageLegalCapabilities[] = [],
): WebsitePageLegalSource {
  return {
    listPageCapabilities: () => okAsync(pages),
  };
}

export function makeLegalAuditLog() {
  const events: LegalEvent[] = [];
  const log: LegalAuditLog & { readonly events: LegalEvent[] } = {
    events,
    record: (event) => {
      events.push(event);
    },
  };
  return log;
}

export function makeAllowLimiter(): RateLimiter {
  const allowance = { limit: 60, remaining: 59, resetAfterSeconds: 60, degraded: false };
  return {
    enforce: () => okAsync(allowance),
    enforceAll: () => okAsync([allowance]),
  };
}
