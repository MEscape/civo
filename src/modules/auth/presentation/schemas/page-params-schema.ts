import { z } from 'zod';

import { RETURN_PATH_MAX_LENGTH } from '../navigation/return-path';

import { tokenSchema } from './auth-fields-schema';

/** Invitation tokens are issued by `Sha256TokenGenerator` as base64url; reset tokens are opaque Better Auth tokens. */
const INVITATION_TOKEN_PATTERN = /^[A-Za-z0-9_-]+$/;
const optionalResetToken = tokenSchema.optional().catch(undefined);
const optionalInvitationToken = tokenSchema
  .regex(INVITATION_TOKEN_PATTERN)
  .optional()
  .catch(undefined);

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
  return { returnTo: returnToSchema.parse(raw).returnTo };
}

export function parseResetPasswordPageParams(raw: unknown): {
  readonly token: string | undefined;
} {
  return { token: resetTokenSchema.parse(raw).token };
}

export function parseAcceptInvitationPageParams(raw: unknown): {
  readonly token: string | undefined;
} {
  return { token: invitationTokenSchema.parse(raw).token };
}

/** `hasFailed` is true when Better Auth redirected back with an `error` parameter. */
export function parseEmailVerifiedPageParams(raw: unknown): {
  readonly hasFailed: boolean;
  readonly invitationToken: string | undefined;
} {
  const { error, token } = verificationSchema.parse(raw);
  return { hasFailed: error !== undefined, invitationToken: token };
}
