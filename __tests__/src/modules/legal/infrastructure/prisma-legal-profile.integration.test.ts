import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { toTenantId } from '@modules/auth';
import { toLegalProfileId, toWebsiteId } from '@modules/legal/domain/models/ids';
import { buildDefaultLegalProfile } from '@modules/legal/domain/models/legal-profile';
import { PrismaLegalProfileRepository } from '@modules/legal/infrastructure/prisma/prisma-legal-profile.repository';

import { db, disconnectDb } from '@lib/db';

describe('PrismaLegalProfileRepository (real Postgres)', () => {
  const suffix = Math.random().toString(36).slice(2, 10);
  const siteId = `it-legal-site-${suffix}`;
  const otherTenant = toTenantId(`it-legal-other-${suffix}`);
  const websiteId = toWebsiteId(siteId);
  const tenantId = toTenantId(siteId);
  const repository = new PrismaLegalProfileRepository({
    now: () => new Date('2026-06-01T10:00:00.000Z'),
  });

  beforeAll(async () => {
    await db.orm.public.Website.create({
      id: siteId,
      tenantId: siteId,
      name: 'Stadt Legal Integration',
      slug: siteId,
      templateKey: 'civic',
    });
  });

  afterAll(async () => {
    await db.orm.public.Website.where({ id: siteId }).deleteAndCount();
    await disconnectDb();
  });

  it('creates, updates, and enforces tenant isolation for LegalProfile rows', async () => {
    const initial = await repository.findByWebsiteId(websiteId, tenantId);
    expect(initial._unsafeUnwrap()).toBeNull();

    const baseDraft = buildDefaultLegalProfile({
      websiteId,
      tenantId,
      hints: { websiteName: 'Gemeinde Teststadt' },
      fallbackId: toLegalProfileId('00000000-0000-4000-8000-000000000010'),
      updatedAt: new Date('2026-06-01T10:00:00.000Z'),
    });

    const created = (
      await repository.upsert(websiteId, tenantId, {
        ...baseDraft,
        organizationName: 'Gemeinde Teststadt',
        city: 'Teststadt',
      })
    )._unsafeUnwrap();
    expect(created.organizationName).toBe('Gemeinde Teststadt');

    const isolated = await repository.findByWebsiteId(websiteId, otherTenant);
    expect(isolated._unsafeUnwrap()).toBeNull();

    const updated = (
      await repository.upsert(websiteId, tenantId, {
        ...baseDraft,
        organizationName: 'Stadt Teststadt KdöR',
        city: 'Teststadt',
      })
    )._unsafeUnwrap();
    expect(updated.id).toBe(created.id);
    expect(updated.organizationName).toBe('Stadt Teststadt KdöR');
  });
});
