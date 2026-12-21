import { createPersistenceFailures, db } from '@lib/db';
import type { InfrastructureAppError } from '@lib/errors';
import { logger } from '@lib/logger';
import { err, fromThrowableAsync, ok, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { AUTH_ERROR_CODES } from '../../domain/errors/auth-errors';
import { toActorId, toTenantId } from '../../domain/models/ids';
import { PLATFORM_ADMIN_ROLE, ROLES, isRole } from '../../domain/models/role';
import { PLATFORM_TENANT_ID } from '../../domain/models/tenant';
import { MAX_TENANT_MEMBERS } from '../../domain/ports/membership.repository';
import {
  grantPlatformMembership,
  replaceMembershipRoles,
  revokePlatformMembership,
} from '../transactions/membership-role-writes';

import {
  MAX_MEMBERSHIP_ROWS,
  MEMBERSHIP_SELECT,
  toManagedTenants,
  toMemberRoster,
  toMembershipsByActor,
  toRoles,
  toTruncatedActorIds,
} from './membership-record-mapper';

import type { ActorId, TenantId } from '../../domain/models/ids';
import type { TenantRole } from '../../domain/models/role';
import type {
  MemberCounts,
  MemberRoster,
  MembershipRepository,
  MembershipWriteOptions,
  MembershipWriteOutcome,
  PlatformGrantOutcome,
  PlatformRevokeOutcome,
  TenantMembership,
} from '../../domain/ports/membership.repository';

const membershipLogger = logger.withContext({ module: 'auth.membership' });

const failures = createPersistenceFailures({
  module: 'auth.membership.persistence',
  code: AUTH_ERROR_CODES.membershipLookupFailed,
  subject: 'Membership',
});

/** More tenants than this for one person is a data error, not a case to serve. */
const MAX_TENANTS_PER_ACTOR = 50;
const KNOWN_TENANT_ROLES: readonly TenantRole[] = [...ROLES];

export class PrismaMembershipRepository implements MembershipRepository {
  isPlatformAdmin(actorId: ActorId): AppResultAsync<boolean, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        db.orm.public.Membership.where({
          actorId,
          tenantId: PLATFORM_TENANT_ID,
          role: PLATFORM_ADMIN_ROLE,
        })
          .select('role')
          .first(),
      failures.infraOnly('isPlatformAdmin'),
    ).map((record) => record !== null);
  }

  listPlatformAdmins(
    limit: number,
  ): AppResultAsync<
    { readonly ids: readonly ActorId[]; readonly isTruncated: boolean },
    InfrastructureAppError
  > {
    return fromThrowableAsync(
      async () =>
        db.orm.public.Membership.where({ tenantId: PLATFORM_TENANT_ID, role: PLATFORM_ADMIN_ROLE })
          .select('actorId')
          .orderBy([(m) => m.createdAt.asc(), (m) => m.id.asc()])
          .limit(limit + 1)
          .all(),
      failures.infraOnly('listPlatformAdmins'),
    ).map((records) => toTruncatedActorIds(records, limit));
  }

  grantPlatformAdmin(
    actorId: ActorId,
    options?: MembershipWriteOptions,
  ): AppResultAsync<PlatformGrantOutcome, InfrastructureAppError> {
    return fromThrowableAsync(
      () => grantPlatformMembership(actorId, options),
      failures.infraOnly('grantPlatformAdmin'),
    );
  }

  revokePlatformAdmin(
    subjectId: ActorId,
    actor: Parameters<MembershipRepository['revokePlatformAdmin']>[1],
  ): AppResultAsync<PlatformRevokeOutcome, InfrastructureAppError> {
    return fromThrowableAsync(
      () => revokePlatformMembership(subjectId, actor),
      failures.infraOnly('revokePlatformAdmin'),
    );
  }

  /** @owner-scope actor The default website belongs to the authenticated person. */
  findFirstTenant(actorId: ActorId): AppResultAsync<TenantId | null, InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        db.orm.public.Membership.where({ actorId })
          .where((m) => m.tenantId.neq(PLATFORM_TENANT_ID))
          .where((m) => m.role.in([...KNOWN_TENANT_ROLES]))
          .select('tenantId')
          .orderBy([(m) => m.createdAt.asc(), (m) => m.id.asc()])
          .first(),
      failures.infraOnly('findFirstTenant'),
    ).map((record) => (record === null ? null : toTenantId(record.tenantId)));
  }

  findRoles(
    actorId: ActorId,
    tenantId: TenantId,
  ): AppResultAsync<readonly TenantRole[], InfrastructureAppError> {
    return fromThrowableAsync(
      async () =>
        db.orm.public.Membership.where({ actorId, tenantId })
          .select(...MEMBERSHIP_SELECT)
          .orderBy([(membership) => membership.role.asc()])
          .limit(MAX_MEMBERSHIP_ROWS)
          .all(),
      failures.infraOnly('findRoles'),
    ).map((records) => {
      const roles = toRoles(records);
      if (roles.length !== records.length) {
        membershipLogger.warn('auth.membership_unknown_role_ignored', {
          ignoredCount: records.length - roles.length,
        });
      }
      return roles;
    });
  }

  countMembers(tenantId: TenantId): AppResultAsync<MemberCounts, InfrastructureAppError> {
    return fromThrowableAsync(async () => {
      const distinctMembers = db.raw
        .sql`SELECT count(DISTINCT "actorId")::int AS members FROM "Membership"
             WHERE "tenantId" = ${tenantId}
               AND "role"::text = ANY(string_to_array(${KNOWN_TENANT_ROLES.join(',')}, ','))`
        .returnsRow({ members: { codecId: 'pg/int4@1', nullable: false } })
        .build();
      const [people, roles] = await Promise.all([
        db.runtime().query(distinctMembers).firstOrThrow(),
        db.orm.public.Membership.where({ tenantId })
          .where((m) => m.role.in([...KNOWN_TENANT_ROLES]))
          .groupBy('role')
          .aggregate((aggregate) => ({ count: aggregate.count() })),
      ]);
      return { members: people.members, roles };
    }, failures.infraOnly('countMembers')).map(({ members, roles }) => ({
      members,
      byRole: new Map(
        roles.flatMap(({ role, count }) => (isRole(role) ? [[role, count] as const] : [])),
      ),
    }));
  }

  /** @owner-scope platform Everyone who works in any website, for the platform administrator's user list. */
  findMemberIds(
    filter: {
      readonly tenantId: TenantId | null;
      readonly role: TenantRole | null;
      readonly tenantIds?: readonly TenantId[];
    },
    limit: number,
  ): AppResultAsync<
    { readonly ids: readonly ActorId[]; readonly isTruncated: boolean },
    InfrastructureAppError
  > {
    const { tenantIds } = filter;
    if (tenantIds?.length === 0) {
      return okAsync({ ids: [], isTruncated: false });
    }
    return fromThrowableAsync(async () => {
      const members = db.orm.public.Membership.where({
        ...(filter.tenantId === null ? {} : { tenantId: filter.tenantId }),
        ...(filter.role === null ? {} : { role: filter.role }),
      })
        .where((m) => m.tenantId.neq(PLATFORM_TENANT_ID))
        .where((m) => m.role.in(filter.role === null ? [...KNOWN_TENANT_ROLES] : [filter.role]));
      const scoped =
        tenantIds === undefined ? members : members.where((m) => m.tenantId.in([...tenantIds]));
      return scoped
        .groupBy('actorId')
        .orderBy([(m) => m.actorId.asc()])
        .limit(limit + 1)
        .aggregate((aggregate) => ({ count: aggregate.count() }));
    }, failures.infraOnly('findMemberIds')).map((rows) => toTruncatedActorIds(rows, limit));
  }

  /** @owner-scope actor The websites the person holds one of the roles in: bound to the person's own id. */
  findTenantIdsWithRoles(
    actorId: ActorId,
    roles: readonly TenantRole[],
    limit: number,
  ): AppResultAsync<
    { readonly tenantIds: readonly TenantId[]; readonly isTruncated: boolean },
    InfrastructureAppError
  > {
    if (roles.length === 0) {
      return okAsync({ tenantIds: [], isTruncated: false });
    }
    const rowLimit = limit * roles.length;
    return fromThrowableAsync(
      async () =>
        db.orm.public.Membership.where({ actorId })
          .where((m) => m.tenantId.neq(PLATFORM_TENANT_ID))
          .where((m) => m.role.in([...roles]))
          .select('tenantId')
          .orderBy([(m) => m.createdAt.asc(), (m) => m.id.asc()])
          .limit(rowLimit + 1)
          .all(),
      failures.infraOnly('findTenantIdsWithRoles'),
    ).map((records) => toManagedTenants(records, limit, rowLimit));
  }

  /** @owner-scope platform The memberships of the people on one page of the platform administrator's user list. */
  listMembershipsOf(
    actorIds: readonly ActorId[],
    tenantIds?: readonly TenantId[],
  ): AppResultAsync<ReadonlyMap<ActorId, readonly TenantMembership[]>, InfrastructureAppError> {
    if (actorIds.length === 0 || tenantIds?.length === 0) {
      return okAsync(new Map());
    }
    const rowLimit = actorIds.length * MAX_TENANTS_PER_ACTOR * ROLES.length;
    return fromThrowableAsync(async () => {
      const memberships = db.orm.public.Membership.where((m) => m.actorId.in([...actorIds]))
        .where((m) => m.tenantId.neq(PLATFORM_TENANT_ID))
        .where((m) => m.role.in([...KNOWN_TENANT_ROLES]));
      const scoped =
        tenantIds === undefined
          ? memberships
          : memberships.where((m) => m.tenantId.in([...tenantIds]));
      return scoped
        .select('actorId', 'tenantId', 'role')
        .orderBy([(m) => m.createdAt.asc(), (m) => m.role.asc()])
        .limit(rowLimit + 1)
        .all();
    }, failures.infraOnly('listMembershipsOf')).andThen((records) =>
      records.length > rowLimit
        ? err(failures.infraOnly('listMembershipsOf')(new Error('Membership listing over budget.')))
        : ok(toMembershipsByActor(records)),
    );
  }

  listMembers(
    tenantId: TenantId,
    filter: { readonly role: TenantRole | null },
  ): AppResultAsync<MemberRoster, InfrastructureAppError> {
    return this.findMemberIds({ tenantId, role: filter.role }, MAX_TENANT_MEMBERS).andThen(
      ({ ids, isTruncated }) => {
        if (ids.length === 0) {
          return okAsync({ members: new Map(), isTruncated });
        }
        return fromThrowableAsync(
          async () =>
            db.orm.public.Membership.where({ tenantId })
              .where((m) => m.actorId.in([...ids]))
              .where((m) => m.role.in([...KNOWN_TENANT_ROLES]))
              .select('actorId', 'role')
              .orderBy([(m) => m.actorId.asc(), (m) => m.role.asc()])
              .limit(ids.length * MAX_MEMBERSHIP_ROWS)
              .all(),
          failures.infraOnly('listMembers'),
        ).map((records) => toMemberRoster(records, isTruncated));
      },
    );
  }

  replaceRolesKeepingAdministrator(
    actorId: ActorId,
    tenantId: TenantId,
    input: MembershipWriteOptions & { readonly roles: readonly TenantRole[] },
  ): AppResultAsync<MembershipWriteOutcome, InfrastructureAppError> {
    return fromThrowableAsync(
      () => replaceMembershipRoles(actorId, tenantId, input),
      failures.infraOnly('replaceRolesKeepingAdministrator'),
    );
  }

  removeMemberKeepingAdministrator(
    actorId: ActorId,
    tenantId: TenantId,
    options?: MembershipWriteOptions,
  ): AppResultAsync<MembershipWriteOutcome, InfrastructureAppError> {
    return this.replaceRolesKeepingAdministrator(actorId, tenantId, { ...options, roles: [] });
  }

  /** @owner-scope platform Checks membership existence for an explicit bounded set of requested ids. */
  findMembersAmong(
    actorIds: readonly ActorId[],
    tenantIds: readonly TenantId[] | null,
  ): AppResultAsync<readonly ActorId[], InfrastructureAppError> {
    if (actorIds.length === 0 || tenantIds?.length === 0) {
      return okAsync([]);
    }
    return fromThrowableAsync(async () => {
      const base = db.orm.public.Membership.where((m) => m.actorId.in([...actorIds]))
        .where((m) => m.tenantId.neq(PLATFORM_TENANT_ID))
        .where((m) => m.role.in([...KNOWN_TENANT_ROLES]));
      const scoped = tenantIds === null ? base : base.where((m) => m.tenantId.in([...tenantIds]));
      return scoped
        .groupBy('actorId')
        .orderBy([(m) => m.actorId.asc()])
        .limit(actorIds.length)
        .aggregate((aggregate) => ({ count: aggregate.count() }));
    }, failures.infraOnly('findMembersAmong')).map((rows) =>
      rows.map((row) => toActorId(row.actorId)),
    );
  }
}
