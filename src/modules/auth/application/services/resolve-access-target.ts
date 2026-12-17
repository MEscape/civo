import type {
  ConflictAppError,
  InfrastructureAppError,
  NotFoundAppError,
  ValidationAppError,
} from '@lib/errors';
import { ResultAsync, errAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import {
  accessConflict,
  lastAdmin,
  permissionDenied,
  tenantInvalid,
  userNotFound,
} from '../../domain/errors/auth-errors';
import { parseActorId } from '../../domain/models/ids';

import { findAccount } from './find-account';
import { hasPlatformAuthority, resolveTenantReach } from './load-authorized-user-management';
import { membershipWriteOptions } from './membership-write-options';

import type { Actor } from '../../domain/models/actor';
import type { ActorId } from '../../domain/models/ids';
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
export interface AccessChange {
  readonly subject: ActorId;
  readonly options: MembershipWriteOptions;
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
  actor: Actor,
  subject: ActorId,
): AppResultAsync<boolean, AccessTargetError> {
  if (hasPlatformAuthority(actor)) {
    return okAsync(true);
  }
  return resolveTenantReach(deps, actor, 'user.manage').andThen(({ tenantIds }) =>
    deps.members.findMembersAmong([subject], tenantIds).map((found) => found.length > 0),
  );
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
  return parseActorId(rawUserId).asyncAndThen((subject) =>
    ResultAsync.combine([
      deps.tenants.exists(tenantId),
      findAccount(deps.directory, subject),
      isVisibleTo(deps, actor, subject),
    ] as const).andThen(
      ([isWebsite, account, isVisible]): AppResultAsync<
        { readonly subject: ActorId; readonly email: string },
        AccessTargetError
      > => {
        if (!isWebsite) {
          return errAsync(tenantInvalid());
        }
        if (account === null || !isVisible || (requireVerified && !account.emailVerified)) {
          return errAsync(userNotFound());
        }
        return okAsync({ subject, email: account.email });
      },
    ),
  );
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
    readonly expectedRoles?: readonly string[] | undefined;
    readonly requireVerified?: boolean | undefined;
  },
): AppResultAsync<AccessChange, AccessTargetError> {
  const writeOptions = membershipWriteOptions(scope.actor, input.expectedRoles);
  if (writeOptions.isErr()) {
    return errAsync(writeOptions.error);
  }

  return resolveAccessTarget(deps, {
    scope,
    rawUserId: input.userId,
    requireVerified: input.requireVerified ?? false,
  }).andThen(({ subject, email }): AppResultAsync<AccessChange, AccessTargetError> => {
    if (scope.actor.id === subject && !hasPlatformAuthority(scope.actor)) {
      return errAsync(lastAdmin());
    }
    return okAsync({ subject, options: { ...writeOptions.value, subjectEmail: email } });
  });
}
