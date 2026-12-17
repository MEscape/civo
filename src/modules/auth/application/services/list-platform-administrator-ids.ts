import type { InfrastructureAppError } from '@lib/errors';
import { ResultAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import { unique } from '@lib/utils';

import { normalizeEmail } from '../../domain/models/credentials';
import { MAX_PLATFORM_ADMINS_LISTED } from '../auth-limits';

import type { ActorId } from '../../domain/models/ids';
import type { DirectoryUser } from '../../domain/ports/user-directory.port';
import type { UserAdministrationDependencies } from '../auth-dependencies';

export interface PlatformAdministrators {
  readonly ids: readonly ActorId[];
  /** True when more stored administrators exist than one listing reads. */
  readonly isTruncated: boolean;
}

/** Stored roles and verified operator-configured accounts share one platform role indicator and filter. */
export function listPlatformAdministratorIds(
  deps: Pick<UserAdministrationDependencies, 'members' | 'directory' | 'bootstrapAdminEmails'>,
): AppResultAsync<PlatformAdministrators, InfrastructureAppError> {
  const configuredEmails = unique(
    [...(deps.bootstrapAdminEmails ?? [])].map(normalizeEmail).filter((email) => email !== ''),
  );
  const configuredUsers: AppResultAsync<readonly DirectoryUser[], InfrastructureAppError> =
    configuredEmails.length === 0 ? okAsync([]) : deps.directory.findByEmails(configuredEmails);

  return ResultAsync.combine([
    deps.members.listPlatformAdmins(MAX_PLATFORM_ADMINS_LISTED),
    configuredUsers,
  ] as const).map(([stored, configured]): PlatformAdministrators => ({
    ids: unique([
      ...stored.ids,
      ...configured.flatMap((user) => (user.emailVerified ? [user.id] : [])),
    ]),
    isTruncated: stored.isTruncated,
  }));
}
