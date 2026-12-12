import { beforeEach, describe, expect, it, vi } from 'vitest';

import { toTenantId } from '@modules/auth/domain/models/ids';
import { toLegalProfileId, toWebsiteId } from '@modules/legal/domain/models/ids';
import type { LegalProfile } from '@modules/legal/domain/models/legal-profile';
import { PrismaLegalProfileRepository } from '@modules/legal/infrastructure/prisma/prisma-legal-profile.repository';

const dbState = vi.hoisted(() => ({
  firstFind: vi.fn(),
  findWhere: vi.fn(),
  advisoryLock: vi.fn(async () => undefined),
  updateAndCount: vi.fn(),
  create: vi.fn(),
  firstInTx: vi.fn(),
  transactionError: null as Error | null,
}));

vi.mock('@modules/auth', async () => import('@modules/auth/domain/models/ids'));
vi.mock('@lib/db', async () => {
  const failures = await import('@lib/db/persistence-failures');
  const temporal = await import('@lib/db/temporal');
  const json = await import('@lib/db/to-json-value');

  return {
    advisoryLock: dbState.advisoryLock,
    createPersistenceFailures: failures.createPersistenceFailures,
    dateToInstant: temporal.dateToInstant,
    instantToDate: temporal.instantToDate,
    toJsonValue: json.toJsonValue,
    retryTransient: async <T>(fn: () => Promise<T>) => fn(),
    db: {
      orm: {
        public: {
          LegalProfile: {
            where: (filter: unknown) => {
              dbState.findWhere(filter);
              return {
                select: () => ({
                  first: dbState.firstFind,
                }),
              };
            },
          },
        },
      },
      transaction: async <T>(
        fn: (tx: {
          orm: {
            public: {
              LegalProfile: {
                where: () => {
                  updateAndCount: typeof dbState.updateAndCount;
                  select: () => { first: typeof dbState.firstInTx };
                };
                create: typeof dbState.create;
              };
            };
          };
        }) => Promise<T>,
      ) => {
        if (dbState.transactionError !== null) {
          throw dbState.transactionError;
        }
        return fn({
          orm: {
            public: {
              LegalProfile: {
                where: () => ({
                  updateAndCount: dbState.updateAndCount,
                  select: () => ({ first: dbState.firstInTx }),
                }),
                create: dbState.create,
              },
            },
          },
        });
      },
    },
  };
});

const fixedNow = new Date('2026-05-01T10:00:00.000Z');
const repository = new PrismaLegalProfileRepository({ now: () => fixedNow });
const websiteId = toWebsiteId('website-wue');
const tenantId = toTenantId('tenant-wue');

function makeTestProfile(): LegalProfile {
  return {
    id: toLegalProfileId('00000000-0000-4000-8000-000000000010'),
    websiteId,
    tenantId,
    organizationName: 'Stadt Würzburg',
    legalForm: 'Körperschaft des öffentlichen Rechts',
    streetAddress: 'Rückermainstraße 2',
    postalCode: '97070',
    city: 'Würzburg',
    country: 'DE',
    bundesland: 'DE-BY',
    entityKind: 'public_body',
    representatives: 'Oberbürgermeister',
    email: 'info@wuerzburg.de',
    phone: '+49 931 370',
    fax: null,
    websiteUrl: 'https://www.wuerzburg.de',
    registerCourt: null,
    registerNumber: null,
    vatId: 'DE134180000',
    supervisoryAuthorityOverride: null,
    contentResponsibleName: 'Pressestelle',
    contentResponsibleAddress: 'Rückermainstraße 2, 97070 Würzburg',
    dpoName: 'Datenschutzbeauftragter',
    dpoEmail: 'datenschutz@wuerzburg.de',
    dpoPhone: null,
    dpoAddress: null,
    accessibilityStatus: 'partially_compliant',
    accessibilityMethod: 'self_assessment',
    accessibilityStatementDate: '2026-01-15',
    accessibilityReviewDate: null,
    nonAccessibleItems: null,
    accessibilityFeedbackName: null,
    accessibilityFeedbackEmail: 'barrierefrei@wuerzburg.de',
    accessibilityFeedbackPhone: null,
    accessibilityFeedbackAddress: null,
    accessibilityFeedbackUrl: null,
    externalMapsEnabled: false,
    analyticsEnabled: false,
    analyticsProvider: null,
    sessionReplayEnabled: false,
    marketingPixelsEnabled: false,
    customProcessors: [],
    updatedAt: fixedNow,
  };
}

function makeRecord() {
  const base = makeTestProfile();
  return {
    ...base,
    customProcessorsJson: base.customProcessors,
    updatedAt: { epochMilliseconds: fixedNow.getTime() },
  };
}

describe('PrismaLegalProfileRepository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dbState.transactionError = null;
  });

  it('returns null when findByWebsiteId finds no row and scopes by tenantId', async () => {
    dbState.firstFind.mockResolvedValueOnce(null);

    const result = await repository.findByWebsiteId(websiteId, tenantId);

    expect(result._unsafeUnwrap()).toBeNull();
    expect(dbState.findWhere).toHaveBeenCalledWith({ websiteId, tenantId });
  });

  it('maps an existing row from findByWebsiteId into a LegalProfile', async () => {
    const record = makeRecord();
    dbState.firstFind.mockResolvedValueOnce(record);

    const result = await repository.findByWebsiteId(websiteId, tenantId);

    expect(dbState.findWhere).toHaveBeenCalledWith({ websiteId, tenantId });
    expect(result._unsafeUnwrap()).toMatchObject({
      websiteId,
      tenantId,
      organizationName: record.organizationName,
      updatedAt: fixedNow,
    });
  });

  it('fails closed when a persisted record holds invalid enum or processor data', async () => {
    dbState.firstFind.mockResolvedValueOnce({ ...makeRecord(), country: 'XX' });

    const result = await repository.findByWebsiteId(websiteId, tenantId);

    expect(result._unsafeUnwrapErr()).toMatchObject({
      kind: 'infrastructure',
      code: 'legal.persistence_failed',
    });
  });

  it('translates findByWebsiteId failures to legal.persistence_failed', async () => {
    dbState.firstFind.mockRejectedValueOnce(new Error('connection lost'));

    const result = await repository.findByWebsiteId(websiteId, tenantId);

    expect(result._unsafeUnwrapErr()).toMatchObject({
      kind: 'infrastructure',
      code: 'legal.persistence_failed',
    });
  });

  it('updates in place during upsert without inserting when a row already exists', async () => {
    const record = makeRecord();
    dbState.updateAndCount.mockResolvedValueOnce(1);
    dbState.firstInTx.mockResolvedValueOnce(record);

    const result = await repository.upsert(websiteId, tenantId, makeTestProfile());

    expect(dbState.advisoryLock).toHaveBeenCalledWith(
      expect.anything(),
      `legal-profile:${websiteId}`,
    );
    expect(dbState.create).not.toHaveBeenCalled();
    expect(result._unsafeUnwrap().organizationName).toBe(record.organizationName);
  });

  it('creates a new row during upsert when updateAndCount returns 0', async () => {
    const record = makeRecord();
    dbState.updateAndCount.mockResolvedValueOnce(0);
    dbState.create.mockResolvedValueOnce(undefined);
    dbState.firstInTx.mockResolvedValueOnce(record);

    const result = await repository.upsert(websiteId, tenantId, makeTestProfile());

    expect(dbState.create).toHaveBeenCalledTimes(1);
    expect(result._unsafeUnwrap().websiteId).toBe(websiteId);
  });

  it('returns legalPersistenceFailed when the upserted row cannot be re-read', async () => {
    dbState.updateAndCount.mockResolvedValueOnce(1);
    dbState.firstInTx.mockResolvedValueOnce(null);

    const result = await repository.upsert(websiteId, tenantId, makeTestProfile());

    expect(result._unsafeUnwrapErr()).toMatchObject({
      kind: 'infrastructure',
      code: 'legal.persistence_failed',
    });
  });

  it('wraps transaction failures in legal.persistence_failed', async () => {
    dbState.transactionError = new Error('deadlock');

    const result = await repository.upsert(websiteId, tenantId, makeTestProfile());

    expect(result._unsafeUnwrapErr()).toMatchObject({
      kind: 'infrastructure',
      code: 'legal.persistence_failed',
    });
  });
});
