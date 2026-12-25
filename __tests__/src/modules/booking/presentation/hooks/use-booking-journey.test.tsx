import type { ReactNode } from 'react';

import { act, renderHook, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BOOKING_ERROR_CODES as CODES } from '@modules/booking/application/contracts/booking-constraints';
import type { BookingCatalogDto, CatalogServiceDto } from '@modules/booking/client';
import { useBookingJourney } from '@modules/booking/presentation/hooks/use-booking-journey';

const actions = vi.hoisted(() => ({
  slots: vi.fn(),
  hold: vi.fn(),
  release: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock('@modules/booking/presentation/actions/get-available-slots-action', () => ({
  getAvailableSlotsAction: actions.slots,
}));
vi.mock('@modules/booking/presentation/actions/hold-slot-action', () => ({
  holdSlotAction: actions.hold,
}));
vi.mock('@modules/booking/presentation/actions/release-hold-action', () => ({
  releaseHoldAction: actions.release,
}));
vi.mock('@modules/booking/presentation/actions/confirm-booking-action', () => ({
  confirmBookingAction: actions.confirm,
}));

const service = (id: string, locationIds: string[]): CatalogServiceDto => ({
  id,
  name: id,
  description: null,
  category: null,
  instructions: null,
  requiredDocuments: [],
  durationMinutes: 30,
  horizonDays: 30,
  information: [],
  cancellation: { isAllowed: true, deadlineMinutes: 0 },
  rescheduling: { isAllowed: true, deadlineMinutes: 0 },
  locationIds,
});
const CATALOG: BookingCatalogDto = {
  isTruncated: false,
  services: [service('passport', ['hall']), service('waste', ['hall', 'yard'])],
  locations: ['hall', 'yard'].map((id) => ({
    id,
    name: id,
    address: null,
    timeZone: 'Europe/Berlin',
    today: '2030-06-10',
  })),
};
const SLOT = { start: '2030-06-12T08:00:00.000Z', end: '2030-06-12T08:30:00.000Z' };
const HOLD = { id: 'booking-1', status: 'held' };
const refused = (code: string) => ({ ok: false, error: { code, message: '' } });

const wrapper = ({ children }: { children: ReactNode }) => (
  <NextIntlClientProvider locale="en" messages={{}} timeZone="UTC">
    {children}
  </NextIntlClientProvider>
);

function start(isPreview = false) {
  const { result } = renderHook(
    () => useBookingJourney({ websiteId: 'city', catalog: CATALOG, initialMonth: null, isPreview }),
    { wrapper },
  );
  /** Does something and waits for the server's answer. */
  const run = async (step: () => void) => {
    act(step);
    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
    });
  };
  return { result, run };
}

/** Walks to the point where the visitor has a day and its times. */
async function atTimes(isPreview = false) {
  const journey = start(isPreview);
  await journey.run(() => {
    journey.result.current.chooseService('passport');
  });
  await journey.run(() => {
    journey.result.current.chooseDay('2030-06-12');
  });
  return journey;
}

async function atReview(isPreview = false) {
  const journey = await atTimes(isPreview);
  await journey.run(() => {
    journey.result.current.chooseTime(SLOT);
  });
  await journey.run(() => {
    journey.result.current.submitDetails({ name: 'Ada' });
  });
  return journey;
}

beforeEach(() => {
  vi.clearAllMocks();
  actions.slots.mockResolvedValue({ ok: true, data: { slots: [SLOT], isTruncated: false } });
  actions.hold.mockResolvedValue({ ok: true, data: HOLD });
  actions.release.mockResolvedValue({ ok: true, data: null });
  actions.confirm.mockResolvedValue({ ok: true, data: { ...HOLD, status: 'confirmed' } });
});

describe('useBookingJourney', () => {
  it('skips the place when a service has only one, and reads its free days', async () => {
    const { result, run } = start();

    await run(() => {
      result.current.chooseService('passport');
    });

    expect(result.current.state).toMatchObject({
      step: 'date',
      locationId: 'hall',
      month: '2030-06',
    });
    expect(actions.slots).toHaveBeenCalledWith(
      expect.objectContaining({ websiteId: 'city', serviceId: 'passport', locationId: 'hall' }),
    );
  });

  it('asks for the place when there are several, and goes back to it', async () => {
    const { result, run } = start();

    await run(() => {
      result.current.chooseService('waste');
    });
    expect(result.current.state.step).toBe('location');
    expect(actions.slots).not.toHaveBeenCalled();

    await run(() => {
      result.current.chooseLocation('yard');
    });
    expect(result.current.location?.id).toBe('yard');
    await run(() => {
      result.current.showMonth('2030-07');
    });
    expect(result.current.state.month).toBe('2030-07');

    act(() => {
      result.current.back();
    });
    expect(result.current.state.step).toBe('location');
  });

  it('says when the free days or times cannot be read', async () => {
    const { result, run } = start();
    actions.slots.mockResolvedValue(refused('booking.any'));

    await run(() => {
      result.current.chooseService('passport');
    });
    expect(result.current.errorCode).toBe('booking.any');
    await run(() => {
      result.current.chooseDay('2030-06-12');
    });
    expect(result.current.errorCode).toBe('booking.any');
    expect(result.current.state.times).toBeNull();
  });

  it('reserves the chosen time, books it, and is done', async () => {
    const { result, run } = await atReview();
    expect(result.current.state).toMatchObject({ step: 'review', hold: HOLD });

    await run(() => {
      result.current.confirm();
    });

    expect(actions.hold).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ start: SLOT.start, locale: 'en' }),
    );
    expect(actions.confirm).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ websiteId: 'city', bookingId: 'booking-1' }),
    );
    expect(result.current.state).toMatchObject({
      step: 'done',
      booking: { status: 'confirmed' },
    });
  });

  it('gives a reservation back when the visitor chooses again', async () => {
    const { result, run } = await atReview();

    await run(() => {
      result.current.chooseService('waste');
    });

    expect(actions.release).toHaveBeenCalledExactlyOnceWith({
      websiteId: 'city',
      bookingId: 'booking-1',
    });
  });

  it.each([
    [CODES.slotUnavailable, 'slot-taken'],
    [CODES.bookingExpired, 'hold-expired'],
  ])(
    'returns to fresh times and keeps the details when booking fails with %s',
    async (code, notice) => {
      const { result, run } = await atReview();
      actions.confirm.mockResolvedValue(refused(code));
      actions.slots.mockClear();

      await run(() => {
        result.current.confirm();
      });

      expect(result.current.state).toMatchObject({
        step: 'time',
        notice,
        hold: null,
        details: { name: 'Ada' },
      });
      expect(actions.slots).toHaveBeenCalledOnce();
    },
  );

  it('stays where it is on any other refusal', async () => {
    const { result, run } = await atReview();
    actions.confirm.mockResolvedValue(refused('booking.any'));

    await run(() => {
      result.current.confirm();
    });

    expect(result.current.state.step).toBe('review');
    expect(result.current.errorCode).toBe('booking.any');
  });

  it.each([
    [CODES.slotUnavailable, 'slot-taken', null],
    ['booking.any', null, 'booking.any'],
  ])('handles a time that cannot be reserved: %s', async (code, notice, errorCode) => {
    const { result, run } = await atTimes();
    actions.hold.mockResolvedValue(refused(code));

    await run(() => {
      result.current.chooseTime(SLOT);
    });

    expect(result.current.state).toMatchObject({ step: 'time', hold: null, notice });
    expect(result.current.errorCode).toBe(errorCode);
  });

  it('books nothing without a reservation', async () => {
    const { result, run } = await atTimes();

    await run(() => {
      result.current.confirm();
    });

    expect(actions.confirm).not.toHaveBeenCalled();
  });

  it('can be walked through in the preview without reserving or booking anything', async () => {
    const { result, run } = await atReview(true);
    expect(result.current.state.hold).toMatchObject({ reference: 'PREVIEW', status: 'held' });

    await run(() => {
      result.current.confirm();
    });
    expect(result.current.state).toMatchObject({ step: 'done', booking: { status: 'confirmed' } });
    await run(() => {
      result.current.chooseService('waste');
    });

    expect(actions.hold).not.toHaveBeenCalled();
    expect(actions.confirm).not.toHaveBeenCalled();
    expect(actions.release).not.toHaveBeenCalled();
  });
});
