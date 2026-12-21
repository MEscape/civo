/**
 * Domain constants and codes that presentation legitimately needs (form
 * validation, message lookup). Presentation may not import the domain, so
 * they are re-exported here as part of the application's contract. Nothing
 * in this file is defined twice.
 */
export { AUTH_ERROR_CODES, AUTH_VALIDATION_CODES } from '../../domain/errors/auth-errors';
export type { AuthCode } from '../../domain/errors/auth-errors';
export {
  AUTH_LINK_LIFETIME_SECONDS,
  CREDENTIAL_LIMITS,
  EMAIL_PATTERN,
} from '../../domain/models/credentials';
export { actorHasPermission } from '../../domain/models/authorize';
export { ROLES } from '../../domain/models/role';
export type { Role, TenantRole } from '../../domain/models/role';
export { isInvitationToken } from '../../domain/models/invitation';
export type { InvitationRole } from '../../domain/models/invitation';
export { INVITATION_PAGE_SIZE } from '../auth-limits';
export { USER_SORT_FIELDS } from '../../domain/ports/user-directory.port';
export type { UserSortField } from '../../domain/ports/user-directory.port';
export { isValidOpaqueId } from '../../domain/models/ids';
export { isValidWebsiteTenantId, PLATFORM_TENANT_ID } from '../../domain/models/tenant';
