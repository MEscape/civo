'use server';

import { revalidatePath } from 'next/cache';

import { revalidateLocalizedPath } from '@i18n/server';

import { toActionResult } from '@lib/result';
import type { ActionResult } from '@lib/result';

import { getLegalCommands } from '../../composition';
import { toLegalProfileDto, type LegalProfileDto } from '../dto/legal-dto';
import { legalRoutes } from '../routes';
import { parseLegalInput } from '../schemas/parse-legal-input';
import { saveLegalProfileSchema } from '../schemas/save-legal-profile-schema';

export async function saveLegalProfileAction(
  input: unknown,
): Promise<ActionResult<LegalProfileDto>> {
  const result = await parseLegalInput(saveLegalProfileSchema, input).asyncAndThen((command) =>
    getLegalCommands().saveLegalProfile.execute(command),
  );

  if (result.isOk()) {
    revalidateLocalizedPath(legalRoutes.admin(result.value.websiteId));
    revalidatePath(legalRoutes.websiteLayout, 'layout');
  }

  return toActionResult(result.map(toLegalProfileDto));
}
