import { beforeEach, describe, expect, it, vi } from 'vitest';

import { actorHasPermission } from '@modules/auth/domain/models/authorize';
import { PERMISSIONS } from '@modules/auth/domain/models/permission';

import { infrastructureError, unauthorizedError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';

import { getWebsiteAccess, requireWebsiteAccess } from '@/app/_lib/website-access';

const state = vi.hoisted(() => ({
  getCurrentActor: vi.fn(),
  authEnabled: true,
  redirect: vi.fn(() => {
    throw new Error('NEXT_REDIRECT');
  }),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  // Bypass per-render memoization so each test exercises a fresh actor outcome.
  cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  notFound: state.notFound,
}));
vi.mock('@i18n', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  redirect: state.redirect,
}));
vi.mock('@i18n/server', () => ({ getLocale: async () => 'en' }));
vi.mock('@modules/auth', () => ({
  PERMISSIONS,
  actorHasPermission,
  get isAuthEnabled() {
    return state.authEnabled;
  },
  getAuthQueries: () => ({ getCurrentActor: { execute: state.getCurrentActor } }),
}));

const SITE_ID = '3f2b8c1e-5d4a-4f6b-9a7c-0e1d2c3b4a59';
const OTHER_SITE_ID = '00000000-0000-4000-8000-000000000099';

beforeEach(() => {
  vi.clearAllMocks();
  state.authEnabled = true;
});

describe('website-access', () => {
  it('matches uppercase UUID route params against normalized lowercase actor tenantId', async () => {
    state.getCurrentActor.mockReturnValue(
      okAsync({ id: 'actor-1', tenantId: SITE_ID, roles: ['admin'] }),
    );

    const access = await requireWebsiteAccess(SITE_ID.toUpperCase());

    expect(access.tenantId).toBe(SITE_ID);
    expect(access.matchesWebsite(SITE_ID.toUpperCase())).toBe(true);
    expect(access.may('audit.read')).toBe(true);
    expect(access.maySection('users')).toBe(true);
  });

  it('maps reserved platform scope to null tenantId and returns 404 on website routes', async () => {
    state.getCurrentActor.mockReturnValue(
      okAsync({ id: 'actor-1', tenantId: 'platform', roles: ['platform_admin'] }),
    );

    const access = await getWebsiteAccess();
    expect(access.tenantId).toBeNull();
    expect(access.may('website.create')).toBe(true);

    await expect(requireWebsiteAccess(SITE_ID)).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('returns 404 when the active tenant belongs to a different website', async () => {
    state.getCurrentActor.mockReturnValue(
      okAsync({ id: 'actor-1', tenantId: OTHER_SITE_ID, roles: ['admin'] }),
    );

    await expect(requireWebsiteAccess(SITE_ID)).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('redirects unauthenticated callers to sign-in instead of returning 404', async () => {
    state.getCurrentActor.mockReturnValue(
      errAsync(unauthorizedError('auth.unauthenticated', 'Sign in required.')),
    );

    await expect(requireWebsiteAccess(SITE_ID)).rejects.toThrow('NEXT_REDIRECT');
    expect(state.notFound).not.toHaveBeenCalled();
  });

  it('escalates infrastructure failures instead of swallowing them as 404', async () => {
    const failure = infrastructureError('auth.session_lookup_failed', 'Database down.');
    state.getCurrentActor.mockReturnValue(errAsync(failure));

    await expect(getWebsiteAccess()).rejects.toMatchObject({ cause: failure });
    await expect(requireWebsiteAccess(SITE_ID)).rejects.toMatchObject({ cause: failure });
    expect(state.notFound).not.toHaveBeenCalled();
  });

  it('hides the users section when authentication is disabled', async () => {
    state.authEnabled = false;
    state.getCurrentActor.mockReturnValue(
      okAsync({ id: 'dev-actor', tenantId: SITE_ID, roles: ['admin'] }),
    );

    const access = await requireWebsiteAccess(SITE_ID);
    expect(access.may('user.read')).toBe(true);
    expect(access.maySection('users')).toBe(false);
  });
});
