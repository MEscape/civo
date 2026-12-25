#!/usr/bin/env -S node
import type {
  Contract as End,
  Contract as Start,
} from '../../snapshots/c82016627f586e844051efd96803a9f577128e3efd0506ba7076f6d1c17cf3d9/contract';
import endContract from '../../snapshots/c82016627f586e844051efd96803a9f577128e3efd0506ba7076f6d1c17cf3d9/contract.json' with { type: 'json' };
import startContract from '../../snapshots/c82016627f586e844051efd96803a9f577128e3efd0506ba7076f6d1c17cf3d9/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, rawSql } from '@prisma/orm-postgres/migration';

/**
 * Tables whose repositories never write `updatedAt`. The others set it on every write, some as a
 * compare-and-swap token. They must stay out: a trigger cannot tell a value written again from one
 * left alone, so it would replace what the repository wrote.
 */
const STAMPED_TABLES = [
  'DataSource',
  'Dataset',
  'EmployeePreference',
  'PageConfig',
  'Website',
] as const;

/** A function the contract cannot express. Replacing an equal one is harmless, so it always runs. */
function triggerFunction(name: string, body: string) {
  const label = `Create ${name}()`;
  return rawSql({
    id: `function.${name}`,
    label,
    operationClass: 'additive',
    target: { id: 'postgres' },
    precheck: [],
    execute: [
      {
        description: label,
        sql: `CREATE OR REPLACE FUNCTION "public"."${name}"() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n${body}\nEND\n$$`,
        params: [],
      },
    ],
    postcheck: [],
  });
}

/** A `BEFORE UPDATE` row trigger; skipped where it already exists. */
function beforeUpdate(table: string, name: string, functionName: string, label: string) {
  return rawSql({
    id: `trigger.${name}`,
    label,
    operationClass: 'additive',
    target: { id: 'postgres' },
    precheck: [],
    execute: [
      {
        description: label,
        sql: `CREATE TRIGGER "${name}" BEFORE UPDATE ON "public"."${table}" FOR EACH ROW EXECUTE FUNCTION "public"."${functionName}"()`,
        params: [],
      },
    ],
    postcheck: [
      {
        description: `verify trigger "${name}" exists`,
        sql: 'SELECT EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relname = $2 AND t.tgname = $3) AS "result"',
        params: ['public', table, name],
      },
    ],
  });
}

/**
 * Restores the row guards of the first baseline, which the rebuilt baseline of 2026-10-30 lost.
 * They live only here: the Prisma contract has no notion of functions or triggers.
 */
export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      // An update that leaves `updatedAt` alone gets the time of the write.
      triggerFunction(
        'set_updated_at',
        `  IF NEW."updatedAt" IS NOT DISTINCT FROM OLD."updatedAt" THEN
    NEW."updatedAt" := now();
  END IF;
  RETURN NEW;`,
      ),
      ...STAMPED_TABLES.map((table) =>
        beforeUpdate(
          table,
          `${table}_set_updated_at`,
          'set_updated_at',
          `Stamp updatedAt on ${table}`,
        ),
      ),

      // Rows can be deleted (retention, website) but never changed.
      triggerFunction(
        'refuse_update',
        `  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';`,
      ),
      beforeUpdate(
        'AuditEntry',
        'AuditEntry_append_only',
        'refuse_update',
        'Keep the audit trail append-only',
      ),

      // Rollback is a pointer change because a stored release never changes; only its status moves.
      triggerFunction(
        'freeze_release',
        `  IF NEW."id" IS DISTINCT FROM OLD."id"
    OR NEW."websiteId" IS DISTINCT FROM OLD."websiteId"
    OR NEW."releaseNumber" IS DISTINCT FROM OLD."releaseNumber"
    OR NEW."snapshot" IS DISTINCT FROM OLD."snapshot"
    OR NEW."snapshotHash" IS DISTINCT FROM OLD."snapshotHash"
    OR NEW."note" IS DISTINCT FROM OLD."note"
    OR NEW."changes" IS DISTINCT FROM OLD."changes"
    OR NEW."publishedBy" IS DISTINCT FROM OLD."publishedBy"
    OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt"
    OR (OLD."publishedAt" IS NOT NULL AND NEW."publishedAt" IS DISTINCT FROM OLD."publishedAt") THEN
    RAISE EXCEPTION 'a release is immutable: only its status can change' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;`,
      ),
      {
        ...beforeUpdate(
          'WebsiteRelease',
          'WebsiteRelease_frozen',
          'freeze_release',
          'Freeze stored releases',
        ),
        // The contract hash stays the same, so `db migrate` finds this migration only through an
        // invariant that `refs/release.json` requires. Prisma reads invariants from `data` operations.
        operationClass: 'data' as const,
        invariantId: 'row-guard-triggers',
      },
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
