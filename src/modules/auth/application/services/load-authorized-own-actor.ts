import type { AppResultAsync } from '@lib/result';

import type { Actor } from '../../domain/models/actor';
import type { AuthorizationError } from '../authorization-service';
import type { ProfileDependencies } from '../profile-dependencies';

/** Resolves the authenticated actor for own-account operations independent of website membership. */
export function loadAuthorizedOwnActor(
  deps: Pick<ProfileDependencies, 'authorization'>,
): AppResultAsync<Actor, AuthorizationError> {
  return deps.authorization.requireActor();
}
