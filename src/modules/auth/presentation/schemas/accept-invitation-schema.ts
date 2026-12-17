import { z } from 'zod';

import {
  AUTH_VALIDATION_CODES as CODES,
  isInvitationToken,
} from '../../application/contracts/auth-constraints';

import { nameSchema, newPasswordSchema, tokenSchema } from './auth-fields-schema';

const invitationTokenSchema = tokenSchema.refine(isInvitationToken, {
  message: CODES.tokenInvalid,
});

function hasCompleteOrAbsentAccount(
  values: { readonly name?: string | undefined; readonly password?: string | undefined },
  ctx: z.RefinementCtx,
): void {
  const hasName = values.name !== undefined;
  const hasPassword = values.password !== undefined;
  if (hasName && !hasPassword) {
    ctx.addIssue({ code: 'custom', path: ['password'], message: CODES.passwordTooShort });
  }
  if (!hasName && hasPassword) {
    ctx.addIssue({ code: 'custom', path: ['name'], message: CODES.nameRequired });
  }
}

/** Form schema: validates password confirmation alongside the token and optional new-account fields. */
export const acceptInvitationSchema = z
  .object({
    token: invitationTokenSchema,
    name: nameSchema.optional(),
    password: newPasswordSchema.optional(),
    confirmPassword: z.string().optional(),
  })
  .superRefine(hasCompleteOrAbsentAccount)
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: CODES.passwordMismatch,
  });

/** Server action boundary schema: the server never needs the confirmation copy of the password. */
export const acceptInvitationActionSchema = z
  .object({
    token: invitationTokenSchema,
    name: nameSchema.optional(),
    password: newPasswordSchema.optional(),
  })
  .superRefine(hasCompleteOrAbsentAccount);

export type AcceptInvitation = z.infer<typeof acceptInvitationSchema>;
