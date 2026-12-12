#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/25dac51b4b491d12ec762b4f2f60ea40f79006bc2ad24d2d7f16ff2c0fd39dfb/contract';
import startContract from '../../snapshots/25dac51b4b491d12ec762b4f2f60ea40f79006bc2ad24d2d7f16ff2c0fd39dfb/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/87d6dd35397f8c822619d1b301053c5a934d465d603684255a8799ab22278fc5/contract';
import endContract from '../../snapshots/87d6dd35397f8c822619d1b301053c5a934d465d603684255a8799ab22278fc5/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'legal_profiles',
        constraint: 'LegalProfile_country_rule_6bab15d8',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'legal_profiles',
        constraint: 'LegalProfile_country_rule_ed5103b4',
        expression: sql`"country" = 'DE'`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
