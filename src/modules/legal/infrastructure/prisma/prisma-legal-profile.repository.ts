import { randomUUID } from 'node:crypto';

import type { TenantId } from '@modules/auth';

import type { Clock } from '@lib/clock';
import {
  advisoryLock,
  createPersistenceFailures,
  dateToInstant,
  db,
  retryTransient,
} from '@lib/db';
import type { InfrastructureAppError } from '@lib/errors';
import { err, fromThrowableAsync, ok, type AppResultAsync } from '@lib/result';

import { LEGAL_ERROR_CODES, legalPersistenceFailed } from '../../domain/errors/legal-errors';

import {
  LEGAL_PROFILE_SELECT,
  toLegalProfile,
  toLegalProfilePersistenceFields,
} from './legal-profile-record-mapper';

import type { WebsiteId } from '../../domain/models/ids';
import type { LegalProfile, LegalProfileDraft } from '../../domain/models/legal-profile';
import type { LegalProfileRepository } from '../../domain/ports/legal-profile.repository';

const failures = createPersistenceFailures({
  module: 'legal.persistence',
  code: LEGAL_ERROR_CODES.persistenceFailed,
  subject: 'LegalProfile',
});

/** Prisma 8 repository storing one website-scoped `LegalProfile` row per `(websiteId, tenantId)`. */
export class PrismaLegalProfileRepository implements LegalProfileRepository {
  constructor(private readonly clock: Clock) {}

  findByWebsiteId(
    websiteId: WebsiteId,
    tenantId: TenantId,
  ): AppResultAsync<LegalProfile | null, InfrastructureAppError> {
    return fromThrowableAsync(
      () =>
        db.orm.public.LegalProfile.where({ websiteId, tenantId })
          .select(...LEGAL_PROFILE_SELECT)
          .first(),
      failures.infraOnly('findByWebsiteId'),
    ).andThen((record) => (record === null ? ok(null) : toLegalProfile(record)));
  }

  upsert(
    websiteId: WebsiteId,
    tenantId: TenantId,
    draft: LegalProfileDraft,
  ): AppResultAsync<LegalProfile, InfrastructureAppError> {
    return fromThrowableAsync(
      () =>
        retryTransient(() =>
          db.transaction(async (tx) => {
            await advisoryLock(tx, `legal-profile:${websiteId}`);
            const now = dateToInstant(this.clock.now());
            const payload = toLegalProfilePersistenceFields(draft);
            const updatedCount = await tx.orm.public.LegalProfile.where({
              websiteId,
              tenantId,
            }).updateAndCount({
              ...payload,
              updatedAt: now,
            });

            if (updatedCount === 0) {
              await tx.orm.public.LegalProfile.create({
                id: randomUUID(),
                tenantId,
                websiteId,
                ...payload,
                createdAt: now,
                updatedAt: now,
              });
            }

            return tx.orm.public.LegalProfile.where({
              websiteId,
              tenantId,
            })
              .select(...LEGAL_PROFILE_SELECT)
              .first();
          }),
        ),
      failures.infraOnly('upsert'),
    ).andThen((record) =>
      record === null ? err(legalPersistenceFailed()) : toLegalProfile(record),
    );
  }
}
