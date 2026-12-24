import { errAsync, okAsync } from 'neverthrow';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { BookingReaders } from '@modules/booking/presentation/loaders/booking-readers';
import { loadBookingsAdministration } from '@modules/booking/presentation/loaders/load-bookings-administration';

import { infrastructureError, notFoundError, validationError } from '@lib/errors';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({ connection: () => Promise.resolve() }));

const list = vi.fn();
const get = vi.fn();
const queries = {
  getBookingNames: { execute: () => okAsync({ locations: [] }) },
  listBookings: { execute: list },
  getBooking: { execute: get },
} as unknown as BookingReaders;
const load = (searchParams: Record<string, string>) =>
  loadBookingsAdministration({ websiteId: 'site', searchParams, queries });
const down = infrastructureError('booking.persistence_failed', 'down');

beforeEach(() => {
  list.mockReset().mockReturnValue(okAsync({ items: [] }));
  get.mockReset();
});

describe('what the bookings page reads', () => {
  it('falls back to today when the days of the address are no span', async () => {
    list.mockReturnValueOnce(errAsync(validationError('booking.validation_failed', 'days', {})));

    await load({ from: '2027-02-02', to: '2027-02-01' });

    expect(list).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenLastCalledWith(
      expect.objectContaining({ from: undefined, to: undefined }),
    );
  });

  it('does not ask again when the storage failed', async () => {
    list.mockReturnValue(errAsync(down));

    await expect(load({})).rejects.toThrow();
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('says a booking is missing only when it is, not when the storage failed', async () => {
    get.mockReturnValueOnce(errAsync(notFoundError('booking.not_found', 'gone')));
    const id = '00000000-0000-4000-8000-000000000301';

    const missing = await load({ booking: id });
    expect(missing).toMatchObject({ selected: null, isSelectedMissing: true });

    get.mockReturnValueOnce(errAsync(down));
    await expect(load({ booking: id })).rejects.toThrow();
  });
});
