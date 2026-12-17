import type { AppError } from '@lib/errors';
import { errAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { BOOKING_ERROR_CODES as CODES } from '../../domain/errors/booking-errors';
import { MAX_STALE_RETRIES } from '../booking-limits';

function retryOn<T, E extends AppError>(
  codes: readonly string[],
  attempt: () => AppResultAsync<T, E>,
): AppResultAsync<T, E> {
  const run = (retriesLeft: number): AppResultAsync<T, E> =>
    attempt().orElse((error) =>
      codes.includes(error.code) && retriesLeft > 0 ? run(retriesLeft - 1) : errAsync(error),
    );
  return run(MAX_STALE_RETRIES);
}

export function retryOnStale<T, E extends AppError>(
  attempt: () => AppResultAsync<T, E>,
): AppResultAsync<T, E> {
  return retryOn([CODES.bookingStale], attempt);
}

export function retryOnLostRace<T, E extends AppError>(
  attempt: () => AppResultAsync<T, E>,
): AppResultAsync<T, E> {
  return retryOn([CODES.bookingStale, CODES.resourceTaken, CODES.referenceTaken], attempt);
}
