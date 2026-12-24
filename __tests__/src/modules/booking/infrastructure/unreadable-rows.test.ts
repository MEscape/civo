import { beforeEach, describe, expect, it, vi } from 'vitest';

import { toTenantId } from '@modules/auth';
import { toActorId } from '@modules/auth/domain/models/ids';
import { privateSessionKey } from '@modules/booking/domain/models/booking-session';
import {
  toBookableResourceId,
  toBookingId,
  toBookingLocationId,
  toWebsiteId,
} from '@modules/booking/domain/models/ids';
import type { BookingScope } from '@modules/booking/domain/ports/booking.repository';
import type { StoredEmployee } from '@modules/booking/domain/ports/team.repository';
import { hasOpenPoolCapacity } from '@modules/booking/infrastructure/transactions/open-pool-capacity';
import { writeEmployeeChange } from '@modules/booking/infrastructure/transactions/team-write-transactions';

import { NOW, makeBooking, unitOf } from '../support/booking-fixtures';

/** What each table answers with, whatever is asked of it: these tests are about reading rows, not queries. */
const tables = vi.hoisted((): Record<string, unknown[]> => ({}));
const written = vi.hoisted((): string[] => []);

vi.mock('@modules/auth', () => ({ toTenantId: (value: string) => value }));
vi.mock('@lib/db', async () => {
  const rollback = await vi.importActual<object>('../../../../../src/lib/db/rollback');
  const tableOf = (name: string): object =>
    new Proxy(
      {},
      {
        get: (_target, method) => () => {
          switch (method) {
            case 'all':
              return Promise.resolve(tables[name] ?? []);
            case 'first':
              return Promise.resolve(tables[name]?.[0] ?? null);
            case 'updateAndCount':
              written.push(name);
              return Promise.resolve(1);
            default:
              return tableOf(name);
          }
        },
      },
    );
  const orm = { public: new Proxy({}, { get: (_target, name) => tableOf(String(name)) }) };
  return {
    ...rollback,
    db: { orm, transaction: (body: (tx: unknown) => unknown) => body({ orm }) },
    advisoryLock: () => Promise.resolve(),
    retryTransient: (run: () => unknown) => run(),
    instantToDate: (record: string) => new Date(record),
    dateToInstant: (date: Date) => date.toISOString(),
    toJsonValue: (value: unknown) => value,
  };
});

const scope: BookingScope = { tenantId: toTenantId('site'), websiteId: toWebsiteId('site') };
const INSTANT = '2027-01-11T09:00:00Z';
/** A booking whose canceller is not one the module knows. */
const unreadableBooking = {
  id: 'b1',
  tenantId: 'site',
  serviceId: 's1',
  locationId: 'l1',
  reference: 'ABCDEFGH23',
  status: 'CONFIRMED',
  start: INSTANT,
  end: '2027-01-11T09:30:00Z',
  occupiedStart: INSTANT,
  occupiedEnd: '2027-01-11T09:30:00Z',
  participants: 1,
  sessionKey: 'booking:b1',
  sessionCapacity: 1,
  serviceSnapshot: null,
  customer: null,
  holdExpiresAt: null,
  rescheduleCount: 0,
  cancelledAt: null,
  cancelledBy: 'somebody',
  createdAt: '2027-01-05T08:00:00Z',
  updatedAt: '2027-01-05T08:00:00Z',
  assignments: [],
};

describe('rows a write cannot read', () => {
  beforeEach(() => {
    for (const name of Object.keys(tables)) {
      delete tables[name];
    }
    written.length = 0;
  });

  it('takes nobody off the team while one of their bookings cannot be read', async () => {
    tables['Booking'] = [unreadableBooking];
    const employee: StoredEmployee = {
      id: toBookableResourceId('anna'),
      actorId: toActorId('actor-anna'),
      name: 'Anna',
      locationId: toBookingLocationId('l1'),
      skills: [],
      isActive: false,
      availability: null,
      coverage: [],
      updatedAt: NOW,
    };

    const outcome = await writeEmployeeChange(scope, {
      stored: employee,
      expected: NOW,
      now: NOW,
      withdraw: { bookingIds: [toBookingId('b1')], actorId: toActorId('manager') },
    });

    expect(outcome).toMatchObject({
      kind: 'rolled-back',
      refusal: { kind: 'infrastructure', code: 'booking.persistence_failed' },
    });
  });

  it('does not count a booking it cannot read as free capacity', async () => {
    tables['Booking'] = [unreadableBooking];
    const booking = makeBooking({ assignments: [unitOf(null)] });

    const answer = await hasOpenPoolCapacity({ tx: undefined, scope, now: NOW } as never, {
      booking,
      placement: {
        reference: 'REF',
        participants: 1,
        sessionKey: privateSessionKey(booking.id),
        sessionCapacity: 1,
        snapshot: null,
      },
    });

    expect(answer).toMatchObject({ error: { code: 'booking.persistence_failed' } });
  });
});
