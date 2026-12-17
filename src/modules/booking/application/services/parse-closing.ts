import type { ValidationAppError } from '@lib/errors';
import { Result, err, ok } from '@lib/result';
import type { AppResult } from '@lib/result';

import {
  BOOKING_VALIDATION_CODES as CODES,
  fieldValidationFailed,
} from '../../domain/errors/booking-errors';
import { DEACTIVATION_MODES } from '../contracts/booking-constraints';

import { parseResolutions } from './closing-resolutions';
import { parseVersion } from './parse-version';
import { parseScope } from './service-impact';

import type { BookingId } from '../../domain/models/ids';
import type { Instant } from '../../domain/time/instant';
import type {
  DeactivationMode,
  DeactivationScope,
  ServiceResolution,
} from '../contracts/booking-constraints';
import type { DeactivateServiceInput } from '../contracts/service-inputs';

export interface Closing {
  readonly scope: DeactivationScope;
  readonly mode: DeactivationMode;
  readonly decided: ReadonlyMap<BookingId, ServiceResolution>;
  readonly version: Instant;
  readonly settingVersion: Instant;
}

function parseMode(raw: string): AppResult<DeactivationMode, ValidationAppError> {
  const mode = DEACTIVATION_MODES.find((candidate) => candidate === raw);
  return mode === undefined ? err(fieldValidationFailed('mode', CODES.idInvalid)) : ok(mode);
}

export function parseClosing(
  input: DeactivateServiceInput,
): AppResult<Closing, ValidationAppError> {
  return Result.combine([
    parseScope(input.scope),
    parseMode(input.mode),
    parseResolutions(input.resolutions),
    parseVersion('expectedVersion', input.expectedVersion),
    parseVersion('expectedSettingVersion', input.expectedSettingVersion),
  ]).map(([scope, mode, decided, version, settingVersion]) => ({
    scope,
    mode,
    decided,
    version,
    settingVersion,
  }));
}
