import { describe, expect, it } from 'vitest';

import { toActorId } from '@modules/auth/domain/models/ids';
import { PLATFORM_TENANT_ID } from '@modules/auth/domain/models/tenant';
import {
  toMemberRoster,
  toMembershipsByActor,
  toRoles,
} from '@modules/auth/infrastructure/prisma/membership-record-mapper';

describe('membership-record-mapper infrastructure mapper', () => {
  describe('toRoles', () => {
    it('filters recognized roles and discards unknown roles', () => {
      const records = [
        { role: 'admin' },
        { role: 'unknown_role' },
        { role: 'editor' },
        { role: 'bogus' },
      ];
      expect(toRoles(records)).toEqual(['admin', 'editor']);
    });
  });

  describe('toMembershipsByActor', () => {
    it('groups roles per tenant per actor and excludes platform tenant', () => {
      const records = [
        { actorId: 'user-1', tenantId: 'tenant-a', role: 'admin' },
        { actorId: 'user-1', tenantId: 'tenant-a', role: 'editor' },
        { actorId: 'user-1', tenantId: 'tenant-b', role: 'viewer' },
        { actorId: 'user-1', tenantId: PLATFORM_TENANT_ID, role: 'platform_admin' },
        { actorId: 'user-2', tenantId: 'tenant-a', role: 'editor' },
        { actorId: 'user-2', tenantId: 'tenant-a', role: 'invalid_role' },
      ];

      const result = toMembershipsByActor(records);
      expect(result.size).toBe(2);

      const user1 = result.get(toActorId('user-1'));
      expect(user1).toEqual([
        { tenantId: 'tenant-a', roles: ['admin', 'editor'] },
        { tenantId: 'tenant-b', roles: ['viewer'] },
      ]);

      const user2 = result.get(toActorId('user-2'));
      expect(user2).toEqual([{ tenantId: 'tenant-a', roles: ['editor'] }]);
    });
  });

  describe('toMemberRoster', () => {
    it('builds member roster with aggregated roles', () => {
      const records = [
        { actorId: 'user-1', role: 'admin' },
        { actorId: 'user-1', role: 'editor' },
        { actorId: 'user-2', role: 'viewer' },
      ];

      const roster = toMemberRoster(records, false);
      expect(roster.isTruncated).toBe(false);
      expect(roster.members.size).toBe(2);
      expect(roster.members.get(toActorId('user-1'))).toEqual(['admin', 'editor']);
      expect(roster.members.get(toActorId('user-2'))).toEqual(['viewer']);
    });

    it('keeps every known role of the selected people and ignores unknown data', () => {
      const roster = toMemberRoster(
        [
          { actorId: 'user-1', role: 'admin' },
          { actorId: 'user-1', role: 'viewer' },
          { actorId: 'unknown', role: 'future_role' },
        ],
        false,
      );
      expect(roster.members.get(toActorId('user-1'))).toEqual(['admin', 'viewer']);
      expect(roster.members.has(toActorId('unknown'))).toBe(false);
    });

    it('passes on the truncation the repository found while selecting the people', () => {
      expect(toMemberRoster([], true)).toEqual({ members: new Map(), isTruncated: true });
    });
  });
});
