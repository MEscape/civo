import type { InfrastructureAppError } from '@lib/errors';
import { logger } from '@lib/logger';
import { errAsync, fromThrowableAsync, okAsync } from '@lib/result';
import type { AppResultAsync } from '@lib/result';
import type { ObjectStore } from '@lib/storage';
import { isUuid } from '@lib/utils';

import { AUTH_ERROR_CODES, providerFailed } from '../../domain/errors/auth-errors';

import type { ActorId } from '../../domain/models/ids';
import type { ProfileImage } from '../../domain/models/profile';
import type { ProfileImages } from '../../domain/ports/profile-images.port';

const UPLOAD_LIFETIME_SECONDS = 60;
const UPLOAD_TIMEOUT_MS = 10_000;

const imageLogger = logger.withContext({ module: 'auth.profile-images' });

function logFailure(
  event: string,
  failure: InfrastructureAppError,
  context?: Record<string, unknown>,
): InfrastructureAppError {
  imageLogger.error(event, { kind: failure.kind, code: failure.code }, context);
  return failure;
}

/** Uploads server-validated image bytes for an existing account; no upload capability reaches the browser. */
export class StoredProfileImages implements ProfileImages {
  constructor(
    private readonly deps: {
      readonly getStore: () => ObjectStore;
      readonly newId: () => string;
    },
  ) {}

  upload(actorId: ActorId, image: ProfileImage): AppResultAsync<string, InfrastructureAppError> {
    return fromThrowableAsync(
      () =>
        Promise.resolve().then(() => {
          const store = this.deps.getStore();
          const key = `${this.prefix(actorId)}/${this.deps.newId()}`;
          return { store, key, url: store.publicUrl(key) };
        }),
      (cause) => logFailure('auth.profile_image_upload_failed', providerFailed(cause)),
    ).andThen(({ store, key, url }) => {
      if (url === null) {
        return errAsync(logFailure('auth.profile_image_upload_failed', providerFailed(undefined)));
      }
      return store
        .createUploadTarget({
          location: { visibility: 'public', key },
          contentType: image.contentType,
          byteSize: image.bytes.byteLength,
          cacheControl: 'public, max-age=31536000, immutable',
          expiresInSeconds: UPLOAD_LIFETIME_SECONDS,
        })
        .mapErr((cause) => logFailure('auth.profile_image_upload_failed', providerFailed(cause)))
        .andThen((target) =>
          fromThrowableAsync(
            async () => {
              const response = await fetch(target.url, {
                method: 'PUT',
                headers: target.headers,
                body: new Uint8Array(image.bytes),
                signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
              });
              return { ok: response.ok, status: response.status };
            },
            (cause) => logFailure('auth.profile_image_upload_failed', providerFailed(cause)),
          ).andThen(({ ok, status }) => {
            if (ok) {
              return okAsync(url);
            }
            return errAsync(
              logFailure('auth.profile_image_upload_rejected', providerFailed(undefined), {
                status,
              }),
            );
          }),
        );
    });
  }

  remove(actorId: ActorId, url: string): AppResultAsync<void, InfrastructureAppError> {
    return fromThrowableAsync(
      () => Promise.resolve(this.deps.getStore()),
      (cause) => {
        imageLogger.warn('auth.profile_image_cleanup_failed', {
          code: AUTH_ERROR_CODES.providerFailed,
        });
        return providerFailed(cause);
      },
    ).andThen((store) => {
      const prefix = this.prefix(actorId);
      const baseUrl = store.publicUrl(prefix);
      if (baseUrl === null || !url.startsWith(`${baseUrl}/`)) {
        return okAsync(undefined);
      }
      const suffix = url.slice(baseUrl.length + 1);
      if (!isUuid(suffix)) {
        return okAsync(undefined);
      }
      return store.delete({ visibility: 'public', key: `${prefix}/${suffix}` }).mapErr((cause) => {
        imageLogger.warn('auth.profile_image_cleanup_failed', {
          code: AUTH_ERROR_CODES.providerFailed,
        });
        return providerFailed(cause);
      });
    });
  }

  private prefix(actorId: ActorId): string {
    return `profiles/${actorId}`;
  }
}
