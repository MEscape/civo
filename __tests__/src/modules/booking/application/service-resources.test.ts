import { describe, expect, it, vi } from 'vitest';

import { toTenantId } from '@modules/auth';
import {
  qualificationsOf,
  resolveLinks,
  toResourceOption,
  toServiceResources,
} from '@modules/booking/application/services/service-resources';
import type { BookableResource } from '@modules/booking/domain/models/bookable-resource';
import type { BookableResourceId } from '@modules/booking/domain/models/ids';
import {
  toBookableResourceId,
  toBookingLocationId,
  toWebsiteId,
} from '@modules/booking/domain/models/ids';
import type { BookingScope } from '@modules/booking/domain/ports/booking.repository';
import { parseMinutes } from '@modules/booking/domain/time/minutes';

import { okAsync } from '@lib/result';

describe('service-resources application service', () => {
  const scope: BookingScope = {
    tenantId: toTenantId('tenant-1'),
    websiteId: toWebsiteId('web-1'),
  };

  const locationId = toBookingLocationId('00000000-0000-4000-8000-000000000101');

  const employeeResource: BookableResource = {
    id: toBookableResourceId('00000000-0000-4000-8000-000000000301'),
    name: 'Anna Schmidt',
    type: 'employee',
    capacity: null,
    locationId,
    skills: ['passport', 'svc-old-offer', 'id-cards'],
    isActive: true,
    setupMinutes: parseMinutes(0)!,
    teardownMinutes: parseMinutes(0)!,
    availability: null,
    coverage: [],
  };

  const roomResource: BookableResource = {
    id: toBookableResourceId('00000000-0000-4000-8000-000000000302'),
    name: 'Room A',
    type: 'room',
    capacity: 4,
    locationId,
    skills: [],
    isActive: true,
    setupMinutes: parseMinutes(5)!,
    teardownMinutes: parseMinutes(10)!,
    availability: null,
    coverage: [],
  };

  describe('qualificationsOf', () => {
    it('extracts unique, sorted qualifications from employee resources', () => {
      const anotherEmployee: BookableResource = {
        ...employeeResource,
        id: toBookableResourceId('00000000-0000-4000-8000-000000000304'),
        skills: ['passport', 'marriage'],
      };

      const quals = qualificationsOf([employeeResource, roomResource, anotherEmployee]);
      expect(quals).toEqual(['id-cards', 'marriage', 'passport', 'svc-old-offer']);
    });
  });

  describe('toResourceOption & toServiceResources', () => {
    it('maps resource and service counts to view option', () => {
      const useCounts = new Map([[roomResource.id, 3]]);
      const option = toResourceOption(roomResource, useCounts);

      expect(option).toEqual({
        id: roomResource.id,
        name: 'Room A',
        type: 'room',
        capacity: 4,
        isActive: true,
        setupMinutes: 5,
        teardownMinutes: 10,
        usedByServices: 3,
      });
    });

    it('maps links to service resource views, ignoring un-found resources', () => {
      const useCounts = new Map([[roomResource.id, 1]]);
      const links = [
        { resourceId: roomResource.id, resourceType: 'room' as const, isRequired: true },
        {
          resourceId: toBookableResourceId('non-existent'),
          resourceType: 'equipment' as const,
          isRequired: false,
        },
      ];

      const views = toServiceResources(links, [roomResource], useCounts);
      expect(views).toHaveLength(1);
      expect(views[0]?.id).toBe(roomResource.id);
      expect(views[0]?.isRequired).toBe(true);
    });
  });

  describe('resolveLinks', () => {
    const elsewhere: BookableResource = {
      ...roomResource,
      id: toBookableResourceId('00000000-0000-4000-8000-000000000303'),
      locationId: toBookingLocationId('00000000-0000-4000-8000-000000000102'),
      coverage: [],
    };
    const known = [employeeResource, roomResource, elsewhere];
    const findByIds = vi.fn((_scope: BookingScope, ids: readonly BookableResourceId[]) =>
      okAsync(new Map(known.filter(({ id }) => ids.includes(id)).map((one) => [one.id, one]))),
    );
    const resolve = (resources: ReadonlyArray<{ resourceId: string; isRequired: boolean }>) =>
      resolveLinks({ resources: { findByIds, list: vi.fn(), listSummaries: vi.fn() } }, scope, {
        locationId,
        resources,
      });

    it('links the resources the form names, read by their ids', async () => {
      const result = await resolve([{ resourceId: roomResource.id, isRequired: true }]);

      expect(findByIds).toHaveBeenLastCalledWith(scope, [roomResource.id]);
      expect(result._unsafeUnwrap()).toEqual([
        { resourceId: roomResource.id, resourceType: 'room', isRequired: true },
      ]);
    });

    it('refuses an employee, a resource of another location, an unknown one and no id at its row', async () => {
      const result = await resolve([
        { resourceId: employeeResource.id, isRequired: true },
        { resourceId: roomResource.id, isRequired: true },
        { resourceId: elsewhere.id, isRequired: true },
        { resourceId: '00000000-0000-4000-8000-000000000999', isRequired: false },
        { resourceId: 'not-an-id', isRequired: false },
      ]);

      const error = result._unsafeUnwrapErr();
      expect(error.kind === 'validation' && Object.keys(error.fieldErrors)).toEqual([
        'resources.0.resourceId',
        'resources.2.resourceId',
        'resources.3.resourceId',
        'resources.4.resourceId',
      ]);
    });
  });
});
