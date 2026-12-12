/**
 * Browser-safe public API of the auth module: routes, branded ID constructors,
 * and vocabulary that never reach server-only composition.
 */
export { authRoutes } from './presentation/routes';
export { toActorId, toTenantId } from './domain/models/ids';
export type { ActorId, TenantId } from './domain/models/ids';
export { AUTH_ERROR_CODES, AUTH_VALIDATION_CODES } from './domain/errors/auth-errors';
