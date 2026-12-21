import { z } from 'zod';

import { pageParamsSchema } from '@lib/pagination';

import {
  AUTH_VALIDATION_CODES as CODES,
  CREDENTIAL_LIMITS,
  PLATFORM_ADMIN_ROLE,
  PLATFORM_TENANT_ID,
  ROLES,
  isValidOpaqueId,
  isValidWebsiteTenantId,
} from '../../application/contracts/auth-constraints';

import { emailSchema } from './auth-fields-schema';

const opaqueIdSchema = z.string().refine(isValidOpaqueId);
const websiteTenantIdSchema = z
  .string()
  .refine(isValidWebsiteTenantId, { message: CODES.tenantInvalid })
  .transform((value) => value.toLowerCase());
const invitationScopeTenantIdSchema = z
  .string()
  .refine((value) => value === PLATFORM_TENANT_ID || isValidWebsiteTenantId(value), {
    message: CODES.tenantInvalid,
  })
  .transform((value) => (value === PLATFORM_TENANT_ID ? value : value.toLowerCase()));

const roleSchema = z.enum(ROLES, { message: CODES.roleInvalid });
const filterRoleSchema = z.union([roleSchema, z.literal(PLATFORM_ADMIN_ROLE)]);
/** The roles the editor saw; an empty list means it saw no access. Required, so no write is a blind overwrite. */
const expectedRolesSchema = z.array(roleSchema).max(ROLES.length);

const inviteWebsiteSchema = z.object({
  scope: z.literal('website'),
  email: emailSchema,
  role: roleSchema,
  tenantId: websiteTenantIdSchema.optional(),
});

/** A platform invitation carries no role: the platform scope offers exactly one, chosen by the server. */
const invitePlatformSchema = z.object({
  scope: z.literal('platform'),
  email: emailSchema,
});

/** Who is invited and to what. The scope picks the use case's permission. */
export const inviteUserSchema = z.discriminatedUnion('scope', [
  inviteWebsiteSchema,
  invitePlatformSchema,
]);

/** One website's roles for one person, set by an authorized manager: at least one, or remove access instead. */
export const setUserAccessSchema = z.object({
  userId: opaqueIdSchema,
  tenantId: websiteTenantIdSchema,
  roles: z.array(roleSchema).min(1, { message: CODES.rolesRequired }).max(ROLES.length),
  expectedRoles: expectedRolesSchema,
});

export const removeUserAccessSchema = z.object({
  userId: opaqueIdSchema,
  tenantId: websiteTenantIdSchema,
  expectedRoles: expectedRolesSchema,
});

export const platformAdminSchema = z.object({ userId: opaqueIdSchema });

export const revokeInvitationSchema = z.object({
  invitationId: opaqueIdSchema,
  tenantId: invitationScopeTenantIdSchema.optional(),
});

/**
 * The list address parameters of either scope. Untrusted values and the `ANY_FILTER_VALUE`
 * select sentinel fall back to `undefined` instead of failing.
 */
export const userListParamsSchema = pageParamsSchema.extend({
  invitationsPage: z.string().optional().catch(undefined),
  q: z.string().trim().max(CREDENTIAL_LIMITS.searchMax).optional().catch(undefined),
  role: filterRoleSchema.optional().catch(undefined),
  website: z
    .string()
    .refine(isValidWebsiteTenantId)
    .transform((value) => value.toLowerCase())
    .optional()
    .catch(undefined),
  /** Set by the invite page after sending, so the list says the invitation went out. */
  invited: z.literal('1').optional().catch(undefined),
  sort: z.string().optional().catch(undefined),
});
