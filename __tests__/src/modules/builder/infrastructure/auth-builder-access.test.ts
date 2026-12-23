import { describe, expect, it, vi } from 'vitest';

import { toTenantId } from '@modules/auth';
import { toActorId } from '@modules/auth/domain/models/ids';
import { BUILDER_VALIDATION_CODES } from '@modules/builder/domain/errors/builder-errors';
import { toWebsiteId } from '@modules/builder/domain/models/ids';
import { AuthBuilderAccess } from '@modules/builder/infrastructure/access/auth-builder-access';

import { forbiddenError, infrastructureError, unauthorizedError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';

const SITE = '11111111-1111-4111-8111-111111111111';
const ACTOR = { id: toActorId('actor-1'), tenantId: toTenantId(SITE), roles: ['editor' as const] };

describe('AuthBuilderAccess', () => {
  it('validates and lowercases websiteId before delegating to auth', async () => {
    const execute = vi.fn(() => okAsync({ actor: ACTOR, tenantId: toTenantId(SITE) }));
    const access = new AuthBuilderAccess(() => ({ authorizeWebsiteAccess: { execute } }) as never, {
      requireActor: () => okAsync(ACTOR),
    });

    const scope = (
      await access.authorizeWebsite('page.update', SITE.toUpperCase())
    )._unsafeUnwrap();
    expect(execute).toHaveBeenCalledWith('page.update', SITE);
    expect(scope).toEqual({
      actorId: ACTOR.id,
      tenantId: toTenantId(SITE),
      websiteId: toWebsiteId(SITE),
    });
  });

  it('rejects non-string and non-UUID website ids without querying auth', async () => {
    const execute = vi.fn();
    const access = new AuthBuilderAccess(() => ({ authorizeWebsiteAccess: { execute } }) as never, {
      requireActor: () => okAsync(ACTOR),
    });

    const nonString = await access.authorizeWebsite('page.read', 123);
    expect(nonString._unsafeUnwrapErr()).toMatchObject({
      kind: 'validation',
      fieldErrors: { websiteId: [BUILDER_VALIDATION_CODES.idInvalid] },
    });

    const nonUuid = await access.authorizeWebsite('page.read', 'not-a-uuid');
    expect(nonUuid._unsafeUnwrapErr()).toMatchObject({
      kind: 'validation',
      fieldErrors: { websiteId: [BUILDER_VALIDATION_CODES.idInvalid] },
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it('propagates unauthorized before inspecting rawWebsiteId', async () => {
    const access = new AuthBuilderAccess(
      () => ({ authorizeWebsiteAccess: { execute: vi.fn() } }) as never,
      { requireActor: () => errAsync(unauthorizedError('auth.unauthenticated', 'Sign in.')) },
    );

    const result = await access.authorizeWebsite('page.read', 'bad');
    expect(result._unsafeUnwrapErr().kind).toBe('unauthorized');
  });

  it('turns forbidden into false in mayInWebsite, while propagating infrastructure failures', async () => {
    const denied = new AuthBuilderAccess(
      () =>
        ({
          authorizeWebsiteAccess: {
            execute: () => errAsync(forbiddenError('auth.permission_denied', 'No.')),
          },
        }) as never,
      { requireActor: () => okAsync(ACTOR) },
    );
    expect((await denied.mayInWebsite('page.restructure', toWebsiteId(SITE)))._unsafeUnwrap()).toBe(
      false,
    );

    const broken = new AuthBuilderAccess(
      () =>
        ({
          authorizeWebsiteAccess: {
            execute: () => errAsync(infrastructureError('auth.db_down', 'Down.')),
          },
        }) as never,
      { requireActor: () => okAsync(ACTOR) },
    );
    expect(
      (await broken.mayInWebsite('page.restructure', toWebsiteId(SITE)))._unsafeUnwrapErr().kind,
    ).toBe('infrastructure');
  });
});
