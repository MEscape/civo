import { errAsync, fromThrowableAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';

import { providerFailed, unauthenticated } from '../../domain/errors/auth-errors';

import { mapBetterAuthError, narrowAuthenticatorError } from './map-better-auth-error';

import type { ActorId } from '../../domain/models/ids';
import type { AuthenticatorError } from '../../domain/ports/authenticator.port';
import type { OwnProfile, ProfileAccount } from '../../domain/ports/profile-account.port';

interface ProfileApi {
  getSession(input: { readonly headers: Headers }): Promise<{
    readonly user: Omit<OwnProfile, 'image'> & {
      readonly id: string;
      readonly image?: string | null | undefined;
    };
  } | null>;
  updateUser(input: {
    readonly headers: Headers;
    readonly body: { readonly name: string; readonly image?: string | null };
  }): Promise<unknown>;
}

function mapProfileError(thrown: unknown): AuthenticatorError {
  return narrowAuthenticatorError(mapBetterAuthError(thrown, providerFailed));
}

/** Better Auth remains the only writer to its account database. */
export class BetterAuthProfileAccount implements ProfileAccount {
  constructor(
    private readonly deps: {
      readonly getApi: () => ProfileApi;
      readonly getHeaders: () => Promise<Headers>;
    },
  ) {}

  read(actorId: ActorId): AppResultAsync<OwnProfile, AuthenticatorError> {
    return fromThrowableAsync(async () => {
      const headers = await this.deps.getHeaders();
      const session = await this.deps.getApi().getSession({ headers });
      return session?.user;
    }, mapProfileError).andThen((user) =>
      user?.id !== actorId
        ? errAsync(unauthenticated())
        : okAsync({
            name: user.name,
            email: user.email,
            emailVerified: user.emailVerified,
            image: user.image ?? null,
            createdAt: user.createdAt,
          }),
    );
  }

  update(
    actorId: ActorId,
    draft: { readonly name: string; readonly image?: string | null },
  ): AppResultAsync<void, AuthenticatorError> {
    return fromThrowableAsync(async () => {
      const headers = await this.deps.getHeaders();
      const api = this.deps.getApi();
      const session = await api.getSession({ headers });
      return session?.user.id === actorId ? { api, headers } : null;
    }, mapProfileError).andThen((verified) =>
      verified === null
        ? errAsync(unauthenticated())
        : fromThrowableAsync(async () => {
            await verified.api.updateUser({ headers: verified.headers, body: draft });
          }, mapProfileError),
    );
  }
}
