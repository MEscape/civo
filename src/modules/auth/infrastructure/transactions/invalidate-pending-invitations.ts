import { db } from '@lib/db';
import type { Transaction } from '@lib/db';

import { normalizeEmail } from '../../domain/models/credentials';
import { rolesWithPermission } from '../../domain/models/role';
import { PLATFORM_TENANT_ID } from '../../domain/models/tenant';

const MANAGEMENT_ROLES = rolesWithPermission('user.manage');

/** An explicit access decision supersedes older unaccepted offers for that same account and scope. */
export async function invalidatePendingInvitations(
  tx: Transaction,
  input: { readonly tenantId: string; readonly email?: string | undefined },
): Promise<void> {
  if (input.email === undefined) {
    return;
  }
  await tx.orm.public.Invitation.where({
    tenantId: input.tenantId,
    email: normalizeEmail(input.email),
  })
    .where((invitation) => invitation.acceptedAt.isNull())
    .deleteAndCount();
}

/** Offers outlive neither their inviter's authority nor its scope: open offers the person issued there are withdrawn. */
export async function invalidateInvitationsIssuedBy(
  tx: Transaction,
  input: { readonly tenantId: string; readonly invitedBy: string },
): Promise<void> {
  await tx.orm.public.Invitation.where({ tenantId: input.tenantId, invitedBy: input.invitedBy })
    .where((invitation) => invitation.acceptedAt.isNull())
    .deleteAndCount();
}

/**
 * When platform administration is revoked, withdraws open website invitations issued by that person
 * on any website where they do not hold a local `user.manage` membership.
 */
export async function invalidateOrphanedWebsiteInvitationsIssuedBy(
  tx: Transaction,
  input: { readonly invitedBy: string },
): Promise<void> {
  const plan = db.raw.sql`
    DELETE FROM "Invitation" i
     WHERE i."invitedBy" = ${input.invitedBy}
       AND i."tenantId" <> ${PLATFORM_TENANT_ID}
       AND i."acceptedAt" IS NULL
       AND NOT EXISTS (
         SELECT 1
           FROM "Membership" m
          WHERE m."actorId" = ${input.invitedBy}
            AND m."tenantId" = i."tenantId"
            AND m."role"::text = ANY(string_to_array(${MANAGEMENT_ROLES.join(',')}, ','))
       )
    RETURNING i."id"`
    .returnsRow({ id: { codecId: 'pg/text@1', nullable: false } })
    .build();
  await tx.query(plan);
}
