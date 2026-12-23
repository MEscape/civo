import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BUILDER_VALIDATION_CODES } from '@modules/builder/application/contracts/builder-constraints';
import { createPageAction } from '@modules/builder/presentation/actions/create-page-action';
import { savePageConfigAction } from '@modules/builder/presentation/actions/save-page-config-action';

import { forbiddenError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';

const boundary = vi.hoisted(() => ({ create: vi.fn(), save: vi.fn(), revalidate: vi.fn() }));
vi.mock('@modules/builder/composition', () => ({
  getBuilderCommands: () => ({
    createPage: { execute: boundary.create },
    savePageConfig: { execute: boundary.save },
  }),
}));
vi.mock('next/cache', () => ({ revalidatePath: boundary.revalidate }));
beforeEach(() => {
  vi.clearAllMocks();
});
const websiteId = '11111111-1111-4111-8111-111111111111',
  pageId = '22222222-2222-4222-8222-222222222222';
const cacheTargets = [
  [`/en/websites/${websiteId}/builder`],
  [`/de/websites/${websiteId}/builder`],
  ['/[locale]/(protected)/websites/[websiteId]', 'layout'],
];

describe('builder action cache targets and schema validation', () => {
  it('refreshes localized page lists and the website layout after creation', async () => {
    boundary.create.mockReturnValue(
      okAsync({
        id: pageId,
        websiteId,
        title: 'About',
        path: 'about',
        version: 1,
        createdAt: new Date(0),
        updatedAt: new Date(0),
      }),
    );
    expect(await createPageAction({ websiteId, title: 'About', path: 'about' })).toMatchObject({
      ok: true,
    });
    expect(boundary.revalidate.mock.calls).toEqual(cacheTargets);
  });
  it('refreshes the same targets after saving a draft', async () => {
    boundary.save.mockReturnValue(
      okAsync({ pageId, websiteId, path: 'about', version: 2, savedAt: new Date(0) }),
    );
    expect(
      await savePageConfigAction({
        websiteId,
        pageId,
        expectedVersion: 1,
        config: { type: 'page', children: [] },
      }),
    ).toMatchObject({ ok: true });
    expect(boundary.revalidate.mock.calls).toEqual(cacheTargets);
  });
  it('does not invalidate after a refused save', async () => {
    boundary.save.mockReturnValue(errAsync(forbiddenError('auth.permission_denied', 'Denied')));
    expect(
      await savePageConfigAction({
        websiteId,
        pageId,
        expectedVersion: 1,
        config: { type: 'page', children: [] },
      }),
    ).toMatchObject({ ok: false });
    expect(boundary.revalidate).not.toHaveBeenCalled();
  });
  it('rejects non-UUID ids and reserved legal paths before calling use cases', async () => {
    const badId = await createPageAction({ websiteId: 'not-a-uuid', title: 'About', path: 'a' });
    expect(badId).toMatchObject({
      ok: false,
      error: { fieldErrors: { websiteId: [BUILDER_VALIDATION_CODES.idInvalid] } },
    });

    const reserved = await createPageAction({ websiteId, title: 'Privacy', path: 'privacy' });
    expect(reserved).toMatchObject({
      ok: false,
      error: { fieldErrors: { path: [BUILDER_VALIDATION_CODES.pathReserved] } },
    });
    expect(boundary.create).not.toHaveBeenCalled();
  });
});
