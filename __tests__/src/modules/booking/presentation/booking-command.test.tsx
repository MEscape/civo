import { act, renderHook } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useBookingCommand } from '@modules/booking/presentation/hooks/use-booking-command';
import enBooking from '@modules/booking/presentation/i18n/en.json';

const mocks = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('@i18n', () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));

const refusal = (code: string) => () =>
  Promise.resolve({ ok: false as const, error: { kind: 'conflict' as const, code, message: '' } });

async function runWith(code: string) {
  const onRace = vi.fn();
  const { result } = renderHook(() => useBookingCommand(), {
    wrapper: ({ children }) => (
      <NextIntlClientProvider locale="en" messages={enBooking} timeZone="Europe/Berlin">
        {children}
      </NextIntlClientProvider>
    ),
  });
  await act(async () => {
    result.current.run(refusal(code), { onRace });
    await Promise.resolve();
  });
  return { onRace, message: result.current.message };
}

beforeEach(() => {
  mocks.refresh.mockReset();
});

describe('a refused action of a manager', () => {
  it.each(['booking.slot_unavailable', 'booking.capacity_exceeded'])(
    'reads the times again and says why when the time is gone (%s)',
    async (code) => {
      const { onRace, message } = await runWith(code);

      expect(onRace).toHaveBeenCalledTimes(1);
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
      expect(message).not.toBe(enBooking.booking.bookings.actions.refreshed);
    },
  );

  it('says that the booking changed when somebody else was first', async () => {
    const { onRace, message } = await runWith('booking.stale');

    expect(onRace).toHaveBeenCalledTimes(1);
    expect(message).toBe(enBooking.booking.bookings.actions.refreshed);
  });

  it('only says so when nothing on screen is out of date', async () => {
    const { onRace, message } = await runWith('booking.started');

    expect(onRace).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(message).not.toBeNull();
  });
});
