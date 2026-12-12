#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/0769d2f1e0849d430aac12ad45d470b9638a03b198b9050471ad9ae3e831ec83/contract';
import startContract from '../../snapshots/0769d2f1e0849d430aac12ad45d470b9638a03b198b9050471ad9ae3e831ec83/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/25dac51b4b491d12ec762b4f2f60ea40f79006bc2ad24d2d7f16ff2c0fd39dfb/contract';
import endContract from '../../snapshots/25dac51b4b491d12ec762b4f2f60ea40f79006bc2ad24d2d7f16ff2c0fd39dfb/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addCheckConstraint({
        schema: 'public',
        table: 'legal_profiles',
        constraint: 'LegalProfile_bundesland_rule_ed8509a9',
        expression: sql`"bundesland" IN ('DE-BW', 'DE-BY', 'DE-BE', 'DE-BB', 'DE-HB', 'DE-HH', 'DE-HE', 'DE-MV', 'DE-NI', 'DE-NW', 'DE-RP', 'DE-SL', 'DE-SN', 'DE-ST', 'DE-SH', 'DE-TH')`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'legal_profiles',
        constraint: 'LegalProfile_country_rule_6bab15d8',
        expression: sql`"country" IN ('DE', 'AT', 'CH', 'EU_OTHER', 'GLOBAL_OTHER')`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
