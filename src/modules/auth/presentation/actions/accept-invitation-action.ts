'use server';

import { revalidatePath } from 'next/cache';

import { toActionResult } from '@lib/result';
import type { ActionResult } from '@lib/result';

import { getAuthCommands } from '../../composition';
import { ROOT_LAYOUT_PATH } from '../routes';
import { acceptInvitationActionSchema } from '../schemas/accept-invitation-schema';
import { parseAuthInput } from '../schemas/parse-auth-input';

import type { AcceptInvitationOutcome } from '../../application/contracts/invitation-views';

/**
 * Framework adapter: validate, hand the single-use token to the use case, and revalidate
 * the root layout when membership access was granted so navigation reflects the new access.
 */
export async function acceptInvitationAction(
  input: unknown,
): Promise<ActionResult<AcceptInvitationOutcome>> {
  const result = await parseAuthInput(acceptInvitationActionSchema, input).asyncAndThen((values) =>
    getAuthCommands().acceptInvitation.execute(values),
  );

  if (result.isOk() && result.value.status === 'accepted') {
    revalidatePath(ROOT_LAYOUT_PATH, 'layout');
  }
  return toActionResult(result);
}
