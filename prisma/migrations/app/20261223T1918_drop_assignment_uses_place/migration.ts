#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/87d6dd35397f8c822619d1b301053c5a934d465d603684255a8799ab22278fc5/contract';
import startContract from '../../snapshots/87d6dd35397f8c822619d1b301053c5a934d465d603684255a8799ab22278fc5/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/c82016627f586e844051efd96803a9f577128e3efd0506ba7076f6d1c17cf3d9/contract';
import endContract from '../../snapshots/c82016627f586e844051efd96803a9f577128e3efd0506ba7076f6d1c17cf3d9/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [this.dropColumn({ schema: 'public', table: 'BookingAssignment', column: 'usesPlace' })];
  }
}

MigrationCLI.run(import.meta.url, M);
