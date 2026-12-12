import { describe, expect, it } from 'vitest';

import type { LegalProfileView } from '@modules/legal/application/contracts/legal-views';
import {
  buildLegalReleaseSnapshot,
  getLegalCommands,
  getLegalQueries,
  getPlatformLegalDocument,
  provisionInitialLegalProfile,
  restoreStoredLegalSnapshot,
} from '@modules/legal/composition';
import {
  LEGAL_ERROR_CODES,
  fromRateLimitFailure,
  legalInvalidInput,
  legalPersistenceFailed,
  legalSourceFailed,
} from '@modules/legal/domain/errors/legal-errors';
import {
  parseLegalProfileId,
  parseWebsiteId,
  toLegalProfileId,
  toWebsiteId,
} from '@modules/legal/domain/models/ids';
import { toLegalProfileDto } from '@modules/legal/presentation/dto/legal-dto';
import { legalRoutes } from '@modules/legal/presentation/routes';

import { infrastructureError, rateLimitedError } from '@lib/errors';

function makeProfileView(updatedAt: Date): LegalProfileView {
  return {
    id: '00000000-0000-4000-8000-000000000010',
    websiteId: 'site-wue',
    organizationName: 'Stadt Würzburg',
    legalForm: 'Körperschaft des öffentlichen Rechts',
    streetAddress: 'Rückermainstraße 2',
    postalCode: '97070',
    city: 'Würzburg',
    country: 'DE',
    bundesland: 'DE-BY',
    entityKind: 'public_body',
    representatives: 'Oberbürgermeister',
    email: 'info@wuerzburg.de',
    phone: '+49 931 370',
    fax: null,
    websiteUrl: 'https://www.wuerzburg.de',
    registerCourt: null,
    registerNumber: null,
    vatId: null,
    supervisoryAuthorityOverride: null,
    contentResponsibleName: null,
    contentResponsibleAddress: null,
    dpoName: null,
    dpoEmail: null,
    dpoPhone: null,
    dpoAddress: null,
    accessibilityStatus: 'partially_compliant',
    accessibilityMethod: 'self_assessment',
    accessibilityStatementDate: null,
    accessibilityReviewDate: null,
    nonAccessibleItems: null,
    accessibilityFeedbackName: null,
    accessibilityFeedbackEmail: null,
    accessibilityFeedbackPhone: null,
    accessibilityFeedbackAddress: null,
    accessibilityFeedbackUrl: null,
    externalMapsEnabled: false,
    analyticsEnabled: false,
    analyticsProvider: null,
    sessionReplayEnabled: false,
    marketingPixelsEnabled: false,
    customProcessors: [],
    updatedAt,
  };
}

describe('legal domain ids, errors, routes, DTOs, and composition factories', () => {
  it('validates legal profile UUIDs and website ids', () => {
    expect(parseWebsiteId('site-123')._unsafeUnwrap()).toBe(toWebsiteId('site-123'));
    expect(parseWebsiteId('')._unsafeUnwrapErr().code).toBe(LEGAL_ERROR_CODES.invalidInput);

    const uuid = '00000000-0000-4000-8000-000000000042';
    expect(parseLegalProfileId(uuid)._unsafeUnwrap()).toBe(toLegalProfileId(uuid));
    expect(parseLegalProfileId('')._unsafeUnwrapErr().code).toBe(LEGAL_ERROR_CODES.invalidInput);
  });

  it('builds structured domain, source, persistence, and rate-limit errors', () => {
    const withFields = legalInvalidInput({ organizationName: ['err'] });
    expect(withFields.fieldErrors).toEqual({ organizationName: ['err'] });
    expect(legalInvalidInput().fieldErrors).toEqual({});

    expect(legalSourceFailed(new Error('upstream')).code).toBe(LEGAL_ERROR_CODES.sourceFailed);
    expect(legalPersistenceFailed().code).toBe(LEGAL_ERROR_CODES.persistenceFailed);

    expect(fromRateLimitFailure(rateLimitedError('test.limit', 'Too fast', 30))).toMatchObject({
      kind: 'rate_limited',
      code: LEGAL_ERROR_CODES.rateLimited,
      retryAfterSeconds: 30,
    });
    expect(
      fromRateLimitFailure(infrastructureError('test.limiter_failed', 'redis down')),
    ).toMatchObject({
      kind: 'infrastructure',
      code: LEGAL_ERROR_CODES.limiterFailed,
    });
  });

  it('formats admin and public legal routes cleanly', () => {
    expect(legalRoutes.admin('site-1')).toBe('/websites/site-1/legal');
    expect(legalRoutes.publicSite('wuerzburg')).toBe('/s/wuerzburg');
    expect(legalRoutes.publicDocument('wuerzburg', 'privacy')).toBe('/s/wuerzburg/privacy');
  });

  it('maps a LegalProfileView to a JSON-safe LegalProfileDto', () => {
    const updatedAt = new Date('2026-04-10T12:00:00.000Z');
    const profile = makeProfileView(updatedAt);
    const dto = toLegalProfileDto(profile);

    expect(dto.updatedAt).toBe('2026-04-10T12:00:00.000Z');
    expect(dto.organizationName).toBe(profile.organizationName);
    expect(dto.websiteId).toBe(profile.websiteId);
  });

  it('wires composition singletons and rejects corrupt stored legal snapshots', () => {
    expect(getLegalCommands().saveLegalProfile).toBeDefined();
    expect(getLegalQueries().getWebsiteLegalOverview).toBeDefined();
    expect(buildLegalReleaseSnapshot()).toBeDefined();
    expect(getPlatformLegalDocument()).toBeDefined();
    expect(provisionInitialLegalProfile).toBeDefined();
    expect(restoreStoredLegalSnapshot(null)._unsafeUnwrapErr().code).toBe(
      LEGAL_ERROR_CODES.snapshotInvalid,
    );
    expect(restoreStoredLegalSnapshot({ broken: true })._unsafeUnwrapErr().code).toBe(
      LEGAL_ERROR_CODES.snapshotInvalid,
    );
  });
});
