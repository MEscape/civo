'use client';

import { useState, useTransition } from 'react';

import { useRouter } from '@i18n';

import { useTranslations } from '@i18n/client';

import type { ActionResult } from '@lib/result';

import { BOOKING_ERROR_CODES as CODES } from '../../application/contracts/booking-constraints';
import { isTimeTaken } from '../forms/time-taken';
import { MESSAGE_PARAMS, messageKeyForCode } from '../messages/message-keys';

/** Somebody else changed the booking first: what is on screen is old, so it is read again. */
const RACE_CODES: ReadonlySet<string> = new Set([
  CODES.bookingStale,
  CODES.resourceTaken,
  CODES.alreadyAssigned,
]);

export interface CommandOutcome<T> {
  /** After success, with what the server answered; the screen is refreshed in any case. */
  readonly onDone?: (data: T) => void;
  /** After a lost race, once the screen asks the server again. */
  readonly onRace?: () => void;
}

/**
 * Runs one booking action of a manager and says what came of it: success refreshes the screen; a lost
 * race (stale, taken, already assigned) refreshes it too and says the booking changed meanwhile; a
 * time that is no longer free refreshes it and says so; any other refusal is told by its code.
 */
export function useBookingCommand() {
  const t = useTranslations('booking');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function run<T>(action: () => Promise<ActionResult<T>>, outcome: CommandOutcome<T> = {}) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setMessage(t('bookings.actions.saved'));
        outcome.onDone?.(result.data);
        router.refresh();
        return;
      }
      const { code } = result.error;
      const isChanged = RACE_CODES.has(code);
      setMessage(
        isChanged ? t('bookings.actions.refreshed') : t(messageKeyForCode(code), MESSAGE_PARAMS),
      );
      if (isChanged || isTimeTaken(code)) {
        outcome.onRace?.();
        router.refresh();
      }
    });
  }

  return {
    run,
    isPending,
    message,
    clear: () => {
      setMessage(null);
    },
  };
}
