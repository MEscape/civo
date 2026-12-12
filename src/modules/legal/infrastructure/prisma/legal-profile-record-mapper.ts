import { toTenantId } from '@modules/auth';

import { instantToDate, toJsonValue, type InstantRecord } from '@lib/db';
import type { InfrastructureAppError } from '@lib/errors';
import { err, ok, type AppResult } from '@lib/result';
import { arrayOf, isString, objectOf, optional, trimToNull } from '@lib/utils';

import { legalPersistenceFailed } from '../../domain/errors/legal-errors';
import { toLegalProfileId, toWebsiteId } from '../../domain/models/ids';
import {
  isAccessibilityMethod,
  isAccessibilityStatus,
  isBundeslandCode,
  isJurisdictionCountry,
  isLegalEntityKind,
} from '../../domain/models/jurisdiction';

import type {
  CustomProcessor,
  LegalProfile,
  LegalProfileDraft,
} from '../../domain/models/legal-profile';

export interface LegalProfileRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly websiteId: string;
  readonly organizationName: string;
  readonly legalForm: string;
  readonly streetAddress: string;
  readonly postalCode: string;
  readonly city: string;
  readonly country: string;
  readonly bundesland: string;
  readonly entityKind: string;
  readonly representatives: string;
  readonly email: string;
  readonly phone: string;
  readonly fax: string | null;
  readonly websiteUrl: string | null;
  readonly registerCourt: string | null;
  readonly registerNumber: string | null;
  readonly vatId: string | null;
  readonly supervisoryAuthorityOverride: string | null;
  readonly contentResponsibleName: string | null;
  readonly contentResponsibleAddress: string | null;
  readonly dpoName: string | null;
  readonly dpoEmail: string | null;
  readonly dpoPhone: string | null;
  readonly dpoAddress: string | null;
  readonly accessibilityStatus: string;
  readonly accessibilityMethod: string;
  readonly accessibilityStatementDate: string | null;
  readonly accessibilityReviewDate: string | null;
  readonly nonAccessibleItems: string | null;
  readonly accessibilityFeedbackName: string | null;
  readonly accessibilityFeedbackEmail: string | null;
  readonly accessibilityFeedbackPhone: string | null;
  readonly accessibilityFeedbackAddress: string | null;
  readonly accessibilityFeedbackUrl: string | null;
  readonly externalMapsEnabled: boolean;
  readonly analyticsEnabled: boolean;
  readonly analyticsProvider: string | null;
  readonly sessionReplayEnabled: boolean;
  readonly marketingPixelsEnabled: boolean;
  readonly customProcessorsJson: unknown;
  readonly updatedAt: InstantRecord;
}

export const LEGAL_PROFILE_SELECT = [
  'id',
  'tenantId',
  'websiteId',
  'organizationName',
  'legalForm',
  'streetAddress',
  'postalCode',
  'city',
  'country',
  'bundesland',
  'entityKind',
  'representatives',
  'email',
  'phone',
  'fax',
  'websiteUrl',
  'registerCourt',
  'registerNumber',
  'vatId',
  'supervisoryAuthorityOverride',
  'contentResponsibleName',
  'contentResponsibleAddress',
  'dpoName',
  'dpoEmail',
  'dpoPhone',
  'dpoAddress',
  'accessibilityStatus',
  'accessibilityMethod',
  'accessibilityStatementDate',
  'accessibilityReviewDate',
  'nonAccessibleItems',
  'accessibilityFeedbackName',
  'accessibilityFeedbackEmail',
  'accessibilityFeedbackPhone',
  'accessibilityFeedbackAddress',
  'accessibilityFeedbackUrl',
  'externalMapsEnabled',
  'analyticsEnabled',
  'analyticsProvider',
  'sessionReplayEnabled',
  'marketingPixelsEnabled',
  'customProcessorsJson',
  'updatedAt',
] as const satisfies ReadonlyArray<keyof LegalProfileRecord>;

interface RawCustomProcessor {
  readonly id?: string;
  readonly name: string;
  readonly purpose?: string;
  readonly country?: string;
  readonly legalBasis?: string;
  readonly safeguards?: string;
}

const isRawCustomProcessorList = arrayOf(
  objectOf<RawCustomProcessor>({
    id: optional(isString),
    name: isString,
    purpose: optional(isString),
    country: optional(isString),
    legalBasis: optional(isString),
    safeguards: optional(isString),
  }),
);

function toCustomProcessor(item: RawCustomProcessor): CustomProcessor | null {
  const name = trimToNull(item.name);
  if (name === null) {
    return null;
  }
  return {
    id: trimToNull(item.id) ?? name,
    name,
    purpose: trimToNull(item.purpose) ?? '',
    country: trimToNull(item.country) ?? '',
    legalBasis: trimToNull(item.legalBasis) ?? '',
    safeguards: trimToNull(item.safeguards) ?? '',
  };
}

function parseCustomProcessors(raw: unknown): readonly CustomProcessor[] | null {
  if (!isRawCustomProcessorList(raw)) {
    return null;
  }
  const result: CustomProcessor[] = [];
  for (const item of raw) {
    const processor = toCustomProcessor(item);
    if (processor === null) {
      return null;
    }
    result.push(processor);
  }
  return result;
}

export function toLegalProfile(
  record: LegalProfileRecord,
): AppResult<LegalProfile, InfrastructureAppError> {
  if (
    !isJurisdictionCountry(record.country) ||
    !isBundeslandCode(record.bundesland) ||
    !isLegalEntityKind(record.entityKind) ||
    !isAccessibilityStatus(record.accessibilityStatus) ||
    !isAccessibilityMethod(record.accessibilityMethod)
  ) {
    return err(legalPersistenceFailed());
  }
  const { customProcessorsJson, ...columns } = record;
  const customProcessors = parseCustomProcessors(customProcessorsJson);
  if (customProcessors === null) {
    return err(legalPersistenceFailed());
  }

  return ok({
    ...columns,
    id: toLegalProfileId(record.id),
    websiteId: toWebsiteId(record.websiteId),
    tenantId: toTenantId(record.tenantId),
    country: record.country,
    bundesland: record.bundesland,
    entityKind: record.entityKind,
    accessibilityStatus: record.accessibilityStatus,
    accessibilityMethod: record.accessibilityMethod,
    customProcessors,
    updatedAt: instantToDate(record.updatedAt),
  });
}

/** Maps a validated `LegalProfileDraft` into its Prisma column write payload. */
export function toLegalProfilePersistenceFields(draft: LegalProfileDraft) {
  const { customProcessors, ...columns } = draft;
  return {
    ...columns,
    customProcessorsJson: toJsonValue(customProcessors),
  };
}
