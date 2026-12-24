import { describe, expect, it, vi } from 'vitest';

import type { BookingDependencies } from '@modules/booking/application/booking-dependencies';
import { CreateBookingAsStaff } from '@modules/booking/application/commands/create-booking-as-staff';
import {
  toBookableServiceId,
  toBookingId,
  toBookingLocationId,
  toWebsiteId,
} from '@modules/booking/domain/models/ids';
import type { StoredBooking } from '@modules/booking/domain/ports/booking.repository';

import { okAsync } from '@lib/result';

import { MONDAY, employee, makeService } from '../support/booking-fixtures';
import { TENANT, actorOf } from '../support/location-fakes';
import { BERLIN, at } from '../support/time-fixtures';

const websiteId = toWebsiteId('00000000-0000-4000-8000-000000000001');
const serviceId = toBookableServiceId('00000000-0000-4000-8000-000000000201');
const locationId = toBookingLocationId('00000000-0000-4000-8000-000000000101');
const bookingId = toBookingId('00000000-0000-4000-8000-000000000301');

const day = { ranges: [{ startMinute: 480, endMinute: 1080 }], breaks: [] };
const week = { weekly: { 1: day, 2: day, 3: day, 4: day, 5: day, 6: day, 7: day }, exceptions: [] };

/** One employee, so that the first booking takes the only place its own retry could be given. */
function world() {
  const stored: StoredBooking[] = [];
  const service = makeService({
    id: serviceId,
    locations: [
      {
        locationId,
        isActive: true,
        isOnlineBookable: true,
        resources: [],
      },
    ],
  });
  const location = {
    id: locationId,
    name: 'Mitte',
    address: null,
    zone: BERLIN,
    isActive: true,
    openingHours: week,
  };
  const anna = employee('anna', { locationId: location.id, availability: week });
  const deps = {
    access: {
      authorizeWebsite: vi
        .fn()
        .mockReturnValue(
          okAsync({ actor: actorOf('editor'), scope: { tenantId: TENANT, websiteId } }),
        ),
    },
    rateLimiter: { enforce: vi.fn().mockReturnValue(okAsync({})) },
    clock: { now: () => new Date(at('2027-01-10', '12:00')) },
    services: { findById: () => okAsync(service) },
    locations: { findById: () => okAsync(location) },
    resources: { list: () => okAsync([anna]) },
    bookings: {
      findById: (_scope: unknown, id: string) =>
        okAsync(stored.find(({ booking }) => booking.id === id) ?? null),
      listOpen: () => okAsync([]),
      listBlocking: () => okAsync({ bookings: [...stored], isComplete: true }),
      create: vi.fn().mockImplementation((_scope, created) => {
        const next = { ...created, tenantId: TENANT };
        stored.push(next);
        return okAsync(next);
      }),
    },
    identity: {
      nextId: () => toBookingId('00000000-0000-4000-8000-000000000399'),
      idFor: () => bookingId,
      nextReference: () => 'REF-TEST',
    },
    audit: { record: vi.fn() },
    notifier: { notify: vi.fn().mockReturnValue(okAsync(undefined)) },
  } as unknown as BookingDependencies;
  return { deps, stored };
}

const input = {
  websiteId: String(websiteId),
  serviceId,
  locationId,
  start: new Date(at(MONDAY, '10:00')).toISOString(),
  requestKey: 'attempt-1',
  customer: { firstName: 'Julia', email: 'julia@example.org' },
};

describe('CreateBookingAsStaff', () => {
  it('answers a retry with the booking its first try made, though that booking fills the time', async () => {
    const { deps, stored } = world();
    const command = new CreateBookingAsStaff(deps);

    const first = (await command.execute(input))._unsafeUnwrap();
    const again = (await command.execute(input))._unsafeUnwrap();

    expect(again.id).toBe(first.id);
    expect(stored).toHaveLength(1);
    expect(deps.audit.record).toHaveBeenCalledTimes(1);
    expect(deps.notifier.notify).toHaveBeenCalledTimes(1);
  });

  it('refuses a request key that was used for another person', async () => {
    const { deps } = world();
    const command = new CreateBookingAsStaff(deps);
    await command.execute(input);

    const other = await command.execute({
      ...input,
      customer: { firstName: 'Paul', email: 'paul@example.org' },
    });

    expect(other._unsafeUnwrapErr().code).toBe('booking.reference_taken');
  });

  it('refuses a taken time when nothing was stored under the key, or no key was given', async () => {
    const { deps, stored } = world();
    const command = new CreateBookingAsStaff(deps);
    const { requestKey: _requestKey, ...withoutKey } = input;
    await command.execute(withoutKey);
    expect(stored).toHaveLength(1);

    const keyed = await command.execute(input);
    const unkeyed = await command.execute(withoutKey);

    expect(keyed._unsafeUnwrapErr().code).toBe('booking.slot_unavailable');
    expect(unkeyed._unsafeUnwrapErr().code).toBe('booking.slot_unavailable');
  });
});
