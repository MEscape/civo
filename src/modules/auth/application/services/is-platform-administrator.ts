import type { InfrastructureAppError } from '@lib/errors';
import { okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { isConfiguredPlatformAdmin } from '../../domain/models/actor';

import type { DirectoryUser } from '../../domain/ports/user-directory.port';
import type { UserAdministrationDependencies } from '../auth-dependencies';

export { isConfiguredPlatformAdmin };

/** One account's platform role, by membership or by verified operator configuration, without reading the whole list. */
export function isPlatformAdministrator(
  deps: Pick<UserAdministrationDependencies, 'members' | 'bootstrapAdminEmails'>,
  account: DirectoryUser,
): AppResultAsync<boolean, InfrastructureAppError> {
  if (isConfiguredPlatformAdmin(deps.bootstrapAdminEmails, account)) {
    return okAsync(true);
  }
  return deps.members.isPlatformAdmin(account.id);
}
