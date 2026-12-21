import { advisoryLock, dateToInstant, db, retryTransient } from '@lib/db';

import { PLATFORM_ADMIN_ROLE, ROLES } from '../../domain/models/role';
import { PLATFORM_TENANT_ID } from '../../domain/models/tenant';
import { INVITATION_SELECT } from '../prisma/invitation-record-mapper';

import { lockWebsite } from './membership-role-writes';

import type { InvitationRole } from '../../domain/models/invitation';
import type { NewInvitation } from '../../domain/ports/invitation.repository';

const KNOWN_INVITATION_ROLES: readonly InvitationRole[] = [...ROLES, PLATFORM_ADMIN_ROLE];

/**
 * Stores an invitation unless the target website is gone or the address already holds an open one
 * for the scope, in one transaction under a lock per scope and address (plus `FOR KEY SHARE` on the
 * website row for website offers). Concurrent offers queue here, so only one can pass the check.
 * Retried as a whole when the database aborts it as a deadlock or serialization failure.
 */
export function insertPendingInvitation(invitation: NewInvitation, now: Date) {
  return retryTransient(() =>
    db.transaction(async (tx) => {
      await advisoryLock(tx, `invitation:${invitation.tenantId}:${invitation.email}`);
      if (
        invitation.tenantId !== PLATFORM_TENANT_ID &&
        !(await lockWebsite(tx, invitation.tenantId))
      ) {
        return { kind: 'tenant_not_found' as const };
      }
      const pending = await tx.orm.public.Invitation.where({
        tenantId: invitation.tenantId,
        email: invitation.email,
      })
        .where((record) => record.role.in([...KNOWN_INVITATION_ROLES]))
        .where((record) => record.acceptedAt.isNull())
        .where((record) => record.expiresAt.gt(dateToInstant(now)))
        .select('id')
        .first();
      if (pending !== null) {
        return { kind: 'pending' as const };
      }
      const record = await tx.orm.public.Invitation.select(...INVITATION_SELECT).create({
        ...invitation,
        expiresAt: dateToInstant(invitation.expiresAt),
      });
      return { kind: 'created' as const, record };
    }),
  );
}
