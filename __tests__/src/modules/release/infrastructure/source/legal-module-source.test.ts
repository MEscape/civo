import { describe, expect, it, vi } from 'vitest';

import { toTenantId } from '@modules/auth';
import { isComponentLegalRequirementId } from '@modules/component-platform';
import { toWebsiteId } from '@modules/release/domain/models/ids';
import { LegalModuleSource } from '@modules/release/infrastructure/source/legal-module-source';

import { infrastructureError, notFoundError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';

const websiteId = toWebsiteId('site-wue');
const tenantId = toTenantId('tenant-wue');

describe('LegalModuleSource', () => {
  it('forwards tenantId and filters ready page capabilities without re-fetching builder pages', async () => {
    const buildLegalSnapshot = vi.fn(() =>
      okAsync({
        snapshot: { schemaVersion: 1 } as never,
        isPublishReady: true,
        blockingCount: 0,
      }),
    );
    const source = new LegalModuleSource(buildLegalSnapshot, isComponentLegalRequirementId);

    const result = await source.buildForWebsite({
      websiteId,
      tenantId,
      websiteName: 'Stadt Würzburg',
      pages: [
        {
          pageId: 'p-home',
          path: '',
          title: 'Startseite',
          status: 'ready',
          config: {},
          componentTypes: [],
          legalRequirements: ['external_map_tiles', 'not_a_real_requirement'],
        },
        {
          pageId: 'p-draft',
          path: 'draft',
          title: 'Entwurf',
          status: 'config_missing',
          legalRequirements: ['citizen_booking_form'],
        },
      ],
    });

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toEqual({
      snapshot: { schemaVersion: 1 },
      isPublishReady: true,
      blockingCount: 0,
    });
    expect(buildLegalSnapshot).toHaveBeenCalledWith({
      websiteId,
      tenantId: 'tenant-wue',
      websiteName: 'Stadt Würzburg',
      pages: [
        {
          pageId: 'p-home',
          path: '',
          title: 'Startseite',
          capabilities: ['external_map_tiles'],
        },
        {
          pageId: 'p-draft',
          path: 'draft',
          title: 'Entwurf',
          capabilities: [],
        },
      ],
    });
  });

  it('maps unexpected errors such as notFound to release.source_failed while preserving infrastructure errors', async () => {
    const notFoundSource = new LegalModuleSource(() =>
      errAsync(notFoundError('legal.not_found', 'missing')),
    );
    const infraSource = new LegalModuleSource(() =>
      errAsync(infrastructureError('legal.persistence_failed', 'db down')),
    );

    expect(
      (
        await notFoundSource.buildForWebsite({
          websiteId,
          tenantId,
          websiteName: 'Stadt Würzburg',
        })
      )._unsafeUnwrapErr().code,
    ).toBe('release.source_failed');

    expect(
      (
        await infraSource.buildForWebsite({
          websiteId,
          tenantId,
          websiteName: 'Stadt Würzburg',
        })
      )._unsafeUnwrapErr().code,
    ).toBe('legal.persistence_failed');
  });
});
