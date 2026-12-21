import { afterEach, describe, expect, it, vi } from 'vitest';

import { toActorId } from '@modules/auth/domain/models/ids';
import { StoredProfileImages } from '@modules/auth/infrastructure/storage/stored-profile-images';

import type { UploadTarget } from '@lib/storage';

import { InMemoryObjectStore } from '../../../../lib/storage/support/in-memory-object-store';

const actorId = toActorId('account-1');
const imageId = '123e4567-e89b-12d3-a456-426614174000';
const location = { visibility: 'public', key: `profiles/${actorId}/${imageId}` } as const;
const image = {
  contentType: 'image/png',
  bytes: Uint8Array.from(Buffer.from('89504e470d0a1a0a', 'hex')),
};

function world() {
  const store = new InMemoryObjectStore({ clock: { now: () => new Date('2026-01-01') } });
  const targets = new Map<string, UploadTarget>();
  const createTarget = store.createUploadTarget.bind(store);
  store.createUploadTarget = (request) =>
    createTarget(request).map((target) => {
      targets.set(target.url, target);
      return target;
    });
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    const target = targets.get(url);
    if (!target || !(options.body instanceof Uint8Array)) {
      return new Response(null, { status: 400 });
    }
    store.simulateClientUpload(target, { body: options.body, headers: target.headers });
    return new Response(null, { status: 200 });
  });
  return {
    store,
    images: new StoredProfileImages({ getStore: () => store, newId: () => imageId }),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('StoredProfileImages', () => {
  it('stores exact validated bytes and deletes only the owner image', async () => {
    const { images, store } = world();
    const url = (await images.upload(actorId, image))._unsafeUnwrap();
    expect((await store.readStart(location, image.bytes.length))._unsafeUnwrap()).toEqual(
      image.bytes,
    );
    expect(url).toBe(store.publicUrl(location.key));
    expect((await images.remove(actorId, url)).isOk()).toBe(true);
    expect((await store.head(location))._unsafeUnwrap()).toBeNull();
  });

  it('refuses foreign-owner, external, non-UUID and traversal addresses without deleting stored images', async () => {
    const { images, store } = world();
    const url = (await images.upload(actorId, image))._unsafeUnwrap();
    const nonUuidLocation = { visibility: 'public', key: `profiles/${actorId}/deadbeef` } as const;
    const target = (
      await store.createUploadTarget({
        location: nonUuidLocation,
        contentType: image.contentType,
        byteSize: image.bytes.byteLength,
        cacheControl: 'public, max-age=60',
        expiresInSeconds: 60,
      })
    )._unsafeUnwrap();
    store.simulateClientUpload(target, { body: image.bytes, headers: target.headers });

    await images.remove(toActorId('account-2'), url);
    await images.remove(actorId, `https://external.example/profiles/${actorId}/${imageId}`);
    await images.remove(actorId, `${url}/../other`);
    await images.remove(actorId, store.publicUrl(nonUuidLocation.key) ?? '');
    expect((await store.head(location))._unsafeUnwrap()).not.toBeNull();
    expect((await store.head(nonUuidLocation))._unsafeUnwrap()).not.toBeNull();
  });

  it('returns a stable failure and logs structured error metadata when transport rejects or is unavailable', async () => {
    const { images } = world();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
    expect((await images.upload(actorId, image))._unsafeUnwrapErr().code).toBe(
      'auth.provider_failed',
    );

    vi.stubGlobal('fetch', () => Promise.reject(new Error('private service details')));
    expect((await images.upload(actorId, image))._unsafeUnwrapErr().message).not.toContain(
      'private',
    );

    const entries = errorSpy.mock.calls.map(([line]) => JSON.parse(String(line)));
    expect(entries).toEqual([
      expect.objectContaining({
        message: 'auth.profile_image_upload_rejected',
        context: expect.objectContaining({ module: 'auth.profile-images', status: 503 }),
        error: { name: 'infrastructure', message: 'auth.provider_failed' },
      }),
      expect.objectContaining({
        message: 'auth.profile_image_upload_failed',
        context: expect.objectContaining({ module: 'auth.profile-images' }),
        error: { name: 'infrastructure', message: 'auth.provider_failed' },
      }),
    ]);
  });

  it('fails closed with a typed error when store resolution throws synchronously', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const broken = new StoredProfileImages({
      getStore: () => {
        throw new Error('storage misconfigured');
      },
      newId: () => imageId,
    });

    expect((await broken.upload(actorId, image))._unsafeUnwrapErr().code).toBe(
      'auth.provider_failed',
    );
    expect(
      (
        await broken.remove(actorId, `https://files.example/profiles/${actorId}/${imageId}`)
      )._unsafeUnwrapErr().code,
    ).toBe('auth.provider_failed');
  });

  it('logs a stable failure when public URL resolution returns null', async () => {
    const { store, images } = world();
    store.publicUrl = () => null;
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect((await images.upload(actorId, image))._unsafeUnwrapErr().code).toBe(
      'auth.provider_failed',
    );
    expect(JSON.parse(String(errorSpy.mock.calls[0]?.[0]))).toMatchObject({
      message: 'auth.profile_image_upload_failed',
      error: { name: 'infrastructure', message: 'auth.provider_failed' },
    });
  });
});
