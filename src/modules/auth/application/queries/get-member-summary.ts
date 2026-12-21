import { ResultAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { ROLES } from '../../domain/models/role';
import { loadAuthorizedWebsite } from '../services/load-authorized-user-management';

import type { UserAdministrationDependencies } from '../auth-dependencies';
import type { MemberSummaryView } from '../contracts/user-views';
import type { ScopeError } from '../services/load-authorized-user-management';

/**
 * The size of a website's membership at a glance: how many people, how many in
 * each role, and how many invitations are still open. Authorizes the explicit
 * website target (or the actor's valid website scope) before reading counts,
 * never counting reserved platform/unassigned scopes.
 */
export class GetMemberSummary {
  constructor(private readonly deps: UserAdministrationDependencies) {}

  execute(rawTenantId?: string): AppResultAsync<MemberSummaryView, ScopeError> {
    const { members, invitations, clock } = this.deps;

    return loadAuthorizedWebsite(this.deps, {
      permission: 'user.read',
      tenantId: rawTenantId,
    }).andThen(({ tenantId }) =>
      ResultAsync.combine([
        members.countMembers(tenantId),
        invitations.countOpen(tenantId, clock.now()),
      ] as const).map(([counts, openInvitations]) => ({
        members: counts.members,
        byRole: ROLES.map((role) => ({ role, count: counts.byRole.get(role) ?? 0 })),
        openInvitations,
      })),
    );
  }
}
