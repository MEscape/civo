import {
  infrastructureError,
  rateLimitedError,
  unexpectedError,
  validationError,
} from '@lib/errors';
import type { RateLimitFailure } from '@lib/rate-limit';

export const LEGAL_VALIDATION_CODES = {
  websiteIdInvalid: 'legal.validation.website_id_invalid',
  organizationRequired: 'legal.validation.organization_required',
  addressIncomplete: 'legal.validation.address_incomplete',
  contactInvalid: 'legal.validation.contact_invalid',
  emailInvalid: 'legal.validation.email_invalid',
  urlInvalid: 'legal.validation.url_invalid',
  dateInvalid: 'legal.validation.date_invalid',
  processorInvalid: 'legal.validation.processor_invalid',
  valueTooLong: 'legal.validation.value_too_long',
} as const;

export type LegalValidationCode =
  (typeof LEGAL_VALIDATION_CODES)[keyof typeof LEGAL_VALIDATION_CODES];

export const LEGAL_ERROR_CODES = {
  invalidInput: 'legal.invalid_input',
  sourceFailed: 'legal.source_failed',
  persistenceFailed: 'legal.persistence_failed',
  snapshotInvalid: 'legal.snapshot_invalid',
  rateLimited: 'legal.rate_limited',
  limiterFailed: 'legal.limiter_failed',
} as const;

export type LegalErrorCode = (typeof LEGAL_ERROR_CODES)[keyof typeof LEGAL_ERROR_CODES];

export const legalInvalidInput = (fields?: Readonly<Record<string, readonly string[]>>) => {
  const normalized: Record<string, string[]> = {};
  if (fields !== undefined) {
    for (const [key, values] of Object.entries(fields)) {
      normalized[key] = [...values];
    }
  }
  return validationError(
    LEGAL_ERROR_CODES.invalidInput,
    'Check the legal profile settings.',
    normalized,
  );
};

export const legalSourceFailed = (cause?: unknown) =>
  infrastructureError(
    LEGAL_ERROR_CODES.sourceFailed,
    'Legal evaluation data is temporarily unavailable.',
    cause,
  );

export function fromRateLimitFailure(error: RateLimitFailure) {
  return error.kind === 'rate_limited'
    ? rateLimitedError(
        LEGAL_ERROR_CODES.rateLimited,
        'Too many legal settings updates. Try again later.',
        error.retryAfterSeconds,
      )
    : infrastructureError(
        LEGAL_ERROR_CODES.limiterFailed,
        'Legal settings rate limit check failed.',
        error,
      );
}

export const legalPersistenceFailed = () =>
  infrastructureError(
    LEGAL_ERROR_CODES.persistenceFailed,
    'Legal profile could not be loaded after save.',
  );

export const legalSnapshotInvalid = () =>
  unexpectedError(
    LEGAL_ERROR_CODES.snapshotInvalid,
    'Published release legal snapshot is corrupted.',
  );
