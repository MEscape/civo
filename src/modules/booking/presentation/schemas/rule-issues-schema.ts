import { z } from 'zod';

import type { ValidationAppError } from '@lib/errors';
import type { AppResult } from '@lib/result';

import {
  BOOKING_VALIDATION_CODES as CODES,
  LOCATION_LIMITS,
} from '../../application/contracts/booking-constraints';

/** A size limit that stops the check: text that is too long is not read by the rules as well. */
export const tooBig = (code: string) => ({ message: code, abort: true }) as const;

/** The version of a record a change names; the use case compares it, so here it is only text. */
export const versionSchema = z
  .string()
  .min(1, { message: CODES.idInvalid })
  .max(LOCATION_LIMITS.versionMax, { message: CODES.idInvalid });

/** A dotted path from the rules, as the path array the resolver wants: `weekly.0.end` is `['weekly', 0, 'end']`. */
const pathOf = (dotted: string) =>
  dotted.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part));

/** Checks a form with the very function its use case runs: each refusal becomes an issue at its field. */
export const ruleIssues =
  <T>(parse: (value: T) => AppResult<unknown, ValidationAppError>) =>
  (value: T, context: z.RefinementCtx): void => {
    const result = parse(value);
    if (result.isOk()) {
      return;
    }
    for (const [path, codes] of Object.entries(result.error.fieldErrors)) {
      for (const code of codes) {
        context.addIssue({ code: 'custom', path: pathOf(path), message: code });
      }
    }
  };
