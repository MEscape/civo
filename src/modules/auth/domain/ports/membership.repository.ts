import type { InfrastructureAppError } from '@lib/errors';
import type { AppResultAsync } from '@lib/result';

import type { Actor } from '../models/actor';
import type { ActorId, TenantId } from '../models/ids';
import type { TenantRole } from '../models/role';

/** Explicit, non-ambiguous outcomes of replacing or removing a member's roles under the tenant lock. */
export type MembershipWriteOutcome =
  'updated' | 'last_admin' | 'baseline_mismatch' | 'unauthorized' | 'tenant_not_found';

/** Explicit outcomes of granting the platform administrator membership under the platform lock. */
export type PlatformGrantOutcome = 'granted' | 'already_admin' | 'unauthorized';

/** Explicit outcomes of revoking the platform administrator membership under the platform lock. */
export type PlatformRevokeOutcome = 'revoked' | 'not_admin' | 'unauthorized';

/**
 * The application's own record of who holds which roles in which tenant.
 * This, not the authentication provider, is the source of truth for
 * authorization: the provider only proves who someone is.
 */
export interface MembershipRepository {
  findRoles(
    actorId: ActorId,
    tenantId: TenantId,
  ): AppResultAsync<readonly TenantRole[], InfrastructureAppError>;

  /** Whether the person is a platform administrator by stored membership row. */
  isPlatformAdmin(actorId: ActorId): AppResultAsync<boolean, InfrastructureAppError>;

  /** Platform administrators by membership, oldest first, at most `limit`; `isTruncated` says there are more. */
  listPlatformAdmins(
    limit: number,
  ): AppResultAsync<
    { readonly ids: readonly ActorId[]; readonly isTruncated: boolean },
    InfrastructureAppError
  >;

  /** Makes the person a platform administrator. Idempotent and serialized with revocations. */
  grantPlatformAdmin(
    actorId: ActorId,
    options: MembershipAuthorityOptions,
  ): AppResultAsync<PlatformGrantOutcome, InfrastructureAppError>;

  /**
   * Revokes a platform membership only while the initiating actor still has platform authority.
   * Also withdraws open invitations issued by the revoked administrator under their platform authority.
   */
  revokePlatformAdmin(
    subjectId: ActorId,
    options: MembershipAuthorityOptions,
  ): AppResultAsync<PlatformRevokeOutcome, InfrastructureAppError>;

  /** The oldest website membership used when no eligible website hint is selected; no full roster is loaded. */
  findFirstTenant(actorId: ActorId): AppResultAsync<TenantId | null, InfrastructureAppError>;

  /**
   * Every member of the tenant with their roles, optionally only those holding `role`.
   * Bounded by `MAX_TENANT_MEMBERS`.
   */
  listMembers(
    tenantId: TenantId,
    filter: { readonly role: TenantRole | null },
  ): AppResultAsync<MemberRoster, InfrastructureAppError>;

  /**
   * The people holding a role in `tenantId` (any tenant: `null`) and, if given, `role`.
   * Bounded by `limit`; `isTruncated` says there are more. The platform scope is excluded.
   */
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
  >;

  /**
   * The websites where the person holds at least one of `roles`, oldest membership first, at most `limit`.
   * The platform scope is excluded. Bound to the person's own id.
   */
  findTenantIdsWithRoles(
    actorId: ActorId,
    roles: readonly TenantRole[],
    limit: number,
  ): AppResultAsync<
    { readonly tenantIds: readonly TenantId[]; readonly isTruncated: boolean },
    InfrastructureAppError
  >;

  /**
   * Where each of these people holds roles, in one read for all of them.
   * Exceeding the read budget fails explicitly rather than presenting an incomplete access list.
   */
  listMembershipsOf(
    actorIds: readonly ActorId[],
    tenantIds?: readonly TenantId[],
  ): AppResultAsync<ReadonlyMap<ActorId, readonly TenantMembership[]>, InfrastructureAppError>;

  /** How many people hold a role in the tenant, and how many hold each role. */
  countMembers(tenantId: TenantId): AppResultAsync<MemberCounts, InfrastructureAppError>;

  /**
   * Atomically replaces `actorId`'s role set in `tenantId`, serialized per tenant while enforcing
   * website existence, live actor authority, expected role baseline, and last-administrator protection.
   */
  replaceRolesKeepingAdministrator(
    actorId: ActorId,
    tenantId: TenantId,
    input: MembershipWriteOptions & { readonly roles: readonly TenantRole[] },
  ): AppResultAsync<MembershipWriteOutcome, InfrastructureAppError>;

  /** Removing a member is `replaceRolesKeepingAdministrator` with no roles and identical protections. */
  removeMemberKeepingAdministrator(
    actorId: ActorId,
    tenantId: TenantId,
    options: MembershipWriteOptions,
  ): AppResultAsync<MembershipWriteOutcome, InfrastructureAppError>;

  /**
   * Subset of `actorIds` that hold at least one website membership within `tenantIds`
   * (`null`: any website; the platform scope is excluded). Bounded strictly by `actorIds.length`.
   */
  findMembersAmong(
    actorIds: readonly ActorId[],
    tenantIds: readonly TenantId[] | null,
  ): AppResultAsync<readonly ActorId[], InfrastructureAppError>;
}

/** Who writes. Required: their authority is checked again while the write lock is held. */
export interface MembershipAuthorityOptions {
  readonly actor: Actor;
  /** Resolved from the target account, never accepted from a mutation request. */
  readonly subjectEmail?: string;
}

/** A website role write also compares the role baseline the actor saw, when one is given. */
export interface MembershipWriteOptions extends MembershipAuthorityOptions {
  readonly expectedRoles?: readonly TenantRole[];
}

/** One person's roles in one tenant. */
export interface TenantMembership {
  readonly tenantId: TenantId;
  readonly roles: readonly TenantRole[];
}

/** The members of a tenant: actor id to roles, in a stable order. */
export interface MemberRoster {
  readonly members: ReadonlyMap<ActorId, readonly TenantRole[]>;
  readonly isTruncated: boolean;
}

/** The size of a tenant's membership. Roles nobody holds are absent from `byRole`. */
export interface MemberCounts {
  readonly members: number;
  readonly byRole: ReadonlyMap<TenantRole, number>;
}

/** Most members of one tenant the roster reads (see `listMembers`). */
export const MAX_TENANT_MEMBERS = 2_000;
