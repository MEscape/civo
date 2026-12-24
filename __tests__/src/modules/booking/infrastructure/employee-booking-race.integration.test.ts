/**
 * A booking and a change of the employee's calendar that arrive together. Whichever is first, nobody
 * ends up booked with somebody who is not there. Only a real Postgres can show that the lock holds.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { toActorId } from '@modules/auth';
import { BOOKING_ERROR_CODES as CODES } from '@modules/booking/domain/errors/booking-errors';
import { toBookableResourceId } from '@modules/booking/domain/models/ids';
import type { BookingId } from '@modules/booking/domain/models/ids';
import type { StoredEmployee } from '@modules/booking/domain/ports/team.repository';
import { PrismaTeamRepository } from '@modules/booking/infrastructure/prisma/prisma-team.repository';

import { db } from '@lib/db';

import { stored } from '../support/persistence-fixtures';
import { NOW, bookings, useWorld } from '../support/persistence-suite';
import { unwrap } from '../support/time-fixtures';

const team = new PrismaTeamRepository();
const MANAGER = toActorId('manager');
/** Working days of the two weeks after the bookings of the other tests. */
const DAYS = [12, 13, 14, 15, 18, 19, 20, 21];

describe('an employee who leaves while they are being booked (real Postgres)', () => {
  const suite = useWorld();

  async function anna(): Promise<StoredEmployee> {
    const { scope, ids } = suite.world;
    const found = unwrap(await team.findById(scope, toBookableResourceId(ids.anna)));
    if (found === null) {
      throw new Error('fixture: the world has Anna');
    }
    return found;
  }

  const leave = async (reviewedIds: readonly BookingId[] = []) => {
    const employee = await anna();
    return team.save(suite.world.scope, {
      stored: { ...employee, isActive: false },
      expected: employee.updatedAt,
      now: NOW,
      reviewed: { ids: reviewedIds, locationIds: 'all' },
      withdraw: { bookingIds: reviewedIds, actorId: MANAGER },
    });
  };

  /** Anna is there again, whatever the test before did. */
  beforeEach(comeBack);

  async function comeBack() {
    await db.orm.public.BookableResource.where({ id: suite.world.ids.anna }).updateAndCount({
      isActive: true,
    });
  }

  const book = (id: string, time: string, date = '2027-01-11') =>
    bookings.create(
      suite.world.scope,
      stored(suite.world, { id, time, date, units: [suite.world.ids.anna] }),
      NOW,
    );

  it('refuses to book somebody who has left since the times were read', async () => {
    unwrap(await leave());

    expect((await book('after-leaving', '09:00'))._unsafeUnwrapErr().code).toBe(
      CODES.resourceTaken,
    );
  });

  it('refuses to let somebody leave with a booking nobody has looked at, and changes nothing', async () => {
    const booking = unwrap(await book('unseen', '10:00'));

    expect((await leave())._unsafeUnwrapErr().code).toBe(CODES.resourceStale);
    expect((await anna()).isActive).toBe(true);
    expect((await suite.unitsOf(booking)).map(({ resourceId }) => resourceId)).toEqual([
      suite.world.ids.anna,
    ]);

    unwrap(await leave([booking.booking.id]));
    expect((await suite.unitsOf(booking)).map(({ resourceId }) => resourceId)).toEqual([null]);
  });

  it('takes somebody with too many bookings to review off every one that has not begun', async () => {
    const booking = unwrap(await book('beyond-the-review', '14:00'));
    const employee = await anna();

    const left = await team.save(suite.world.scope, {
      stored: { ...employee, isActive: false },
      expected: employee.updatedAt,
      now: NOW,
      withdraw: { bookingIds: 'upcoming', actorId: MANAGER },
    });

    expect(unwrap(left).withdrawn.map(({ bookingId }) => bookingId)).toContain(booking.booking.id);
    expect((await suite.unitsOf(booking)).map(({ resourceId }) => resourceId)).toEqual([null]);
  });

  it('never lets both through at once', async () => {
    const earlier: BookingId[] = [];
    for (const day of DAYS) {
      const [left, booked] = await Promise.all([
        leave(earlier),
        book(`race-${day}`, '10:00', `2027-01-${day}`),
      ]);

      expect([left.isOk(), booked.isOk()].filter(Boolean)).toHaveLength(1);
      if (left.isOk()) {
        await comeBack();
      } else {
        earlier.push(unwrap(booked).booking.id);
      }
    }
  });
});
