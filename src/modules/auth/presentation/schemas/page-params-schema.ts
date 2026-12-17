import { z } from 'zod';

import { isInvitationToken } from '../../application/contracts/auth-constraints';
import { RETURN_PATH_MAX_LENGTH } from '../navigation/return-path';

import { tokenSchema } from './auth-fields-schema';

/** Invitation tokens are issued by `Sha256TokenGenerator` as base64url; reset tokens are opaque Better Auth tokens. */
const optionalResetToken = tokenSchema.optional().catch(undefined);
const optionalInvitationToken = tokenSchema.refine(isInvitationToken).optional().catch(undefined);

const returnToSchema = z.object({
  returnTo: z.string().max(RETURN_PATH_MAX_LENGTH).optional().catch(undefined),
});

const resetTokenSchema = z.object({
  token: optionalResetToken,
});

const invitationTokenSchema = z.object({
  token: optionalInvitationToken,
});

const verificationSchema = z.object({
  error: z.string().optional().catch(undefined),
  token: optionalInvitationToken,
});

export function parseSignInPageParams(raw: unknown): {
  readonly returnTo: string | undefined;
} {
  const parsed = returnToSchema.safeParse(raw);
  return { returnTo: parsed.success ? parsed.data.returnTo : undefined };
}

export function parseResetPasswordPageParams(raw: unknown): {
  readonly token: string | undefined;
} {
  const parsed = resetTokenSchema.safeParse(raw);
  return { token: parsed.success ? parsed.data.token : undefined };
}

export function parseAcceptInvitationPageParams(raw: unknown): {
  readonly token: string | undefined;
} {
  const parsed = invitationTokenSchema.safeParse(raw);
  return { token: parsed.success ? parsed.data.token : undefined };
}

/** `hasFailed` is true when Better Auth redirected back with an `error` parameter. */
export function parseEmailVerifiedPageParams(raw: unknown): {
  readonly hasFailed: boolean;
  readonly invitationToken: string | undefined;
} {
  const parsed = verificationSchema.safeParse(raw);
  return parsed.success
    ? { hasFailed: parsed.data.error !== undefined, invitationToken: parsed.data.token }
    : { hasFailed: false, invitationToken: undefined };
}
