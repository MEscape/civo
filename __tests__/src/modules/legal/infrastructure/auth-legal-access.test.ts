import { describe, expect, it, vi } from 'vitest';

import { toActorId, toTenantId } from '@modules/auth';
import type { Actor } from '@modules/auth';
import { AuthLegalAccess } from '@modules/legal/infrastructure/access/auth-legal-access';

import { forbiddenError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';

const actor: Actor = {
  id: toActorId('actor-1'),
  tenantId: toTenantId('tenant-open'),
  roles: ['admin'],
};

function createAccess(authorizeWebsiteAccess: ReturnType<typeof vi.fn>) {
  return new AuthLegalAccess(
    () => ({ authorizeWebsiteAccess: { execute: authorizeWebsiteAccess } }) as never,
    { requireActor: () => okAsync(actor) },
  );
}

describe('AuthLegalAccess', () => {
  it('authorizes website access and returns target tenant scope with actor id', async () => {
    const targetTenantId = toTenantId('tenant-target');
    const authorize = vi.fn(() =>
      okAsync({
        actor: { id: actor.id, tenantId: targetTenantId, roles: ['editor'] },
        tenantId: targetTenantId,
      }),
    );

    const result = await createAccess(authorize).authorizeWebsite('website.update', 'site-1');

    expect(authorize).toHaveBeenCalledWith('website.update', 'site-1');
    expect(result._unsafeUnwrap()).toEqual({
      websiteId: 'site-1',
      tenantId: 'tenant-target',
      actorId: 'actor-1',
    });
  });

  it('rejects non-string websiteId values before querying auth', async () => {
    const authorize = vi.fn();

    const result = await createAccess(authorize).authorizeWebsite('website.read', 99);

    expect(result._unsafeUnwrapErr()).toMatchObject({
      kind: 'validation',
      code: 'legal.invalid_input',
      fieldErrors: { websiteId: ['legal.validation.website_id_invalid'] },
    });
    expect(authorize).not.toHaveBeenCalled();
  });

  it('rejects empty websiteId strings before querying auth', async () => {
    const authorize = vi.fn();

    const result = await createAccess(authorize).authorizeWebsite('website.read', '');

    expect(result._unsafeUnwrapErr()).toMatchObject({ kind: 'validation' });
    expect(authorize).not.toHaveBeenCalled();
  });

  it('forwards authorization denials unchanged', async () => {
    const denied = forbiddenError('auth.permission_denied', 'Forbidden');
    const authorize = vi.fn(() => errAsync(denied));

    const result = await createAccess(authorize).authorizeWebsite('website.update', 'site-1');

    expect(result._unsafeUnwrapErr()).toBe(denied);
  });
});
