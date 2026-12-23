import type {
  ConflictAppError,
  InfrastructureAppError,
  NotFoundAppError,
  ValidationAppError,
} from '@lib/errors';
import { ResultAsync, errAsync, ok, okAsync } from '@lib/result';
import type { AppResult, AppResultAsync } from '@lib/result';
import { unique } from '@lib/utils';

import {
  accessConflict,
  lastAdmin,
  permissionDenied,
  tenantInvalid,
  userNotFound,
} from '../../domain/errors/auth-errors';
import { parseActorId } from '../../domain/models/ids';
import { createRoleSet } from '../../domain/models/role-set';

import { findAccount } from './find-account';
import { hasPlatformAuthority, resolveTenantReach } from './load-authorized-user-management';

import type { Actor } from '../../domain/models/actor';
import type { ActorId, TenantId } from '../../domain/models/ids';
import type { TenantRole } from '../../domain/models/role';
import type {
  MembershipWriteOptions,
  MembershipWriteOutcome,
} from '../../domain/ports/membership.repository';
import type { PlatformAccessDependencies } from '../auth-dependencies';
import type { AuthorizationError } from '../authorization-service';
import type { AuthorizedScope } from './load-authorized-user-management';

/** Why a person's access to a website cannot be changed from outside it. */
export type AccessTargetError =
  | AuthorizationError
  | InfrastructureAppError
  | NotFoundAppError
  | ValidationAppError
  | ConflictAppError;

/** A validated access change, ready for the membership store. `options` carries the locked-write checks. */
interface AccessChange {
  readonly subject: ActorId;
  readonly options: MembershipWriteOptions & { readonly expectedRoles: readonly TenantRole[] };
}

/** Exhaustive mapping from atomic membership write refusal outcomes to domain errors. */
export function toMembershipWriteError(
  outcome: Exclude<MembershipWriteOutcome, 'updated'>,
): AccessTargetError {
  switch (outcome) {
    case 'last_admin':
      return lastAdmin();
    case 'baseline_mismatch':
      return accessConflict();
    case 'unauthorized':
      return permissionDenied();
    case 'tenant_not_found':
      return tenantInvalid();
  }
}

/** Platform authority sees everyone; a manager only people who belong to a website they manage. */
function isVisibleTo(
  deps: PlatformAccessDependencies,
  input: {
    readonly actor: Actor;
    readonly targetTenantId: TenantId;
    readonly subject: ActorId;
  },
): AppResultAsync<boolean, AccessTargetError> {
  const { actor, targetTenantId, subject } = input;
  if (hasPlatformAuthority(actor)) {
    return okAsync(true);
  }
  return resolveTenantReach(deps, actor, 'user.manage').andThen(({ tenantIds }) => {
    // Include the already-authorized target website so a truncated allowlist never hides its own members.
    const visibleTenants = tenantIds === null ? null : unique([...tenantIds, targetTenantId]);
    return deps.members
      .findMembersAmong([subject], visibleTenants)
      .map((found) => found.length > 0);
  });
}

/**
 * Resolves the target account after verifying website existence, email verification (when granting
 * roles), and visibility to the acting manager. Accounts outside a manager's websites answer like
 * missing accounts so ids cannot probe existence.
 */
function resolveAccessTarget(
  deps: PlatformAccessDependencies,
  target: {
    readonly scope: AuthorizedScope;
    readonly rawUserId: string;
    readonly requireVerified: boolean;
  },
): AppResultAsync<{ readonly subject: ActorId; readonly email: string }, AccessTargetError> {
  const {
    scope: { actor, tenantId },
    rawUserId,
    requireVerified,
  } = target;
  return parseActorId(rawUserId)
    .asyncAndThen((subject) =>
      ResultAsync.combine([
        deps.tenants.exists(tenantId),
        findAccount(deps.directory, subject),
        isVisibleTo(deps, { actor, targetTenantId: tenantId, subject }),
      ] as const).map(([isWebsite, account, isVisible]) => ({
        subject,
        isWebsite,
        account,
        isVisible,
      })),
    )
    .andThen(({ subject, isWebsite, account, isVisible }) => {
      if (!isWebsite) {
        return errAsync(tenantInvalid());
      }
      if (account === null || !isVisible || (requireVerified && !account.emailVerified)) {
        return errAsync(userNotFound());
      }
      return okAsync({ subject, email: account.email });
    });
}

/** An empty baseline means absent membership; any other uses the same role validation as new roles. */
function parseExpectedRoles(
  raw: readonly string[],
): AppResult<readonly TenantRole[], ValidationAppError> {
  return raw.length === 0 ? ok([]) : createRoleSet(raw);
}

/**
 * Everything an access change checks before it writes, in the website the caller was already
 * authorized in: the expected-roles baseline, the target, and that nobody but the platform's
 * administrator changes their own access.
 */
export function resolveAccessChange(
  deps: PlatformAccessDependencies,
  scope: AuthorizedScope,
  input: {
    readonly userId: string;
    readonly expectedRoles: readonly string[];
    readonly requireVerified: boolean;
  },
): AppResultAsync<AccessChange, AccessTargetError> {
  return parseExpectedRoles(input.expectedRoles).asyncAndThen((expectedRoles) =>
    resolveAccessTarget(deps, {
      scope,
      rawUserId: input.userId,
      requireVerified: input.requireVerified,
    }).andThen(({ subject, email }): AppResultAsync<AccessChange, AccessTargetError> => {
      if (scope.actor.id === subject && !hasPlatformAuthority(scope.actor)) {
        return errAsync(lastAdmin());
      }
      return okAsync({
        subject,
        options: { actor: scope.actor, expectedRoles, subjectEmail: email },
      });
    }),
  );
}
