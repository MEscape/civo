// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

import { toActorId } from '@modules/auth';
import { MAX_IMPACT_BOOKINGS } from '@modules/booking/application/booking-limits';
import type { CalendarReads } from '@modules/booking/application/services/calendar-impact';
import { planLeaving, previewLeavingTeam } from '@modules/booking/application/services/leave-team';
import type { StoredBooking } from '@modules/booking/domain/ports/booking.repository';
import type { StoredLocation } from '@modules/booking/domain/ports/location-admin.repository';
import type { StoredEmployee } from '@modules/booking/domain/ports/team.repository';
import { asInstant } from '@modules/booking/domain/time/instant';

import { okAsync } from '@lib/result';

import { LOCATION, NOW, employee } from '../support/booking-fixtures';
import { TENANT, storedBooking } from '../support/location-fakes';
import { BERLIN, at } from '../support/time-fixtures';

function reservedUntil(id: string, expiresAt: number): StoredBooking {
  const stored = storedBooking(id, LOCATION, at('2027-01-15', '10:00'), at('2027-01-15', '10:30'));
  return {
    ...stored,
    booking: { ...stored.booking, status: 'held', holdExpiresAt: asInstant(expiresAt) },
  };
}

describe('previewing that an employee leaves', () => {
  it('names the times visitors are still reserving with them, but none that ran out', async () => {
    const live = reservedUntil('00000000-0000-4000-8000-000000000301', NOW + 1);
    const expired = reservedUntil('00000000-0000-4000-8000-000000000302', NOW);
    const list = vi.fn((_scope: unknown, query: { readonly statuses: readonly string[] }) =>
      okAsync(query.statuses.includes('held') ? [live, expired] : []),
    );
    const deps = {
      bookings: { list },
      locations: { findByIds: () => okAsync(new Map()) },
    } as unknown as CalendarReads;

    const found = await previewLeavingTeam(deps, {
      scope: { tenantId: TENANT, websiteId: TENANT } as never,
      employee: employee('ben') as unknown as StoredEmployee,
      location: { id: LOCATION, zone: BERLIN } as StoredLocation,
      now: NOW,
    });

    expect(found._unsafeUnwrap().affected.map(({ booking }) => booking.id)).toEqual([
      live.booking.id,
    ]);
  });
});

describe('planning that an employee leaves', () => {
  it('takes them off every upcoming booking when there are more than one review names', async () => {
    const stored = storedBooking(
      '00000000-0000-4000-8000-000000000301',
      LOCATION,
      at('2027-01-15', '10:00'),
      at('2027-01-15', '10:30'),
    );
    const deps = {
      bookings: { list: () => okAsync(new Array(MAX_IMPACT_BOOKINGS + 1).fill(stored)) },
      locations: { findByIds: () => okAsync(new Map()) },
    } as unknown as CalendarReads;
    const leaving = employee('ben') as unknown as StoredEmployee;

    const plan = await planLeaving(deps, {
      scope: { tenantId: TENANT, websiteId: TENANT } as never,
      employee: leaving,
      location: { id: LOCATION, zone: BERLIN } as StoredLocation,
      now: NOW,
      expected: leaving.updatedAt,
      acknowledgeImpact: true,
      actorId: toActorId('manager'),
    });

    expect(plan._unsafeUnwrap().withdraw.bookingIds).toBe('upcoming');
  });
});
