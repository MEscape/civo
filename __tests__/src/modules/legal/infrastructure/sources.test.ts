import { describe, expect, it } from 'vitest';

import { toWebsiteId } from '@modules/legal/domain/models/ids';
import { BuilderLegalSource } from '@modules/legal/infrastructure/source/builder-legal-source';

import { infrastructureError } from '@lib/errors';
import { errAsync, okAsync } from '@lib/result';

const websiteId = toWebsiteId('site-wue');

describe('BuilderLegalSource', () => {
  it('collects legal capabilities only for ready pages', async () => {
    const source = new BuilderLegalSource(() =>
      okAsync([
        {
          pageId: 'p1',
          path: '',
          title: 'Startseite',
          status: 'ready',
          config: {},
          legalRequirements: ['external_map_tiles', 'citizen_booking_form'],
        },
        {
          pageId: 'p2',
          path: 'draft',
          title: 'Entwurf',
          status: 'draft',
          config: {},
          legalRequirements: ['analytics_processing'],
        },
        {
          pageId: 'p3',
          path: 'imprint',
          title: 'Impressum',
          status: 'ready',
          config: {},
        },
      ] as never),
    );

    const result = await source.listPageCapabilities(websiteId);

    expect(result._unsafeUnwrap()).toEqual([
      {
        pageId: 'p1',
        path: '',
        title: 'Startseite',
        capabilities: ['external_map_tiles', 'citizen_booking_form'],
      },
      {
        pageId: 'p2',
        path: 'draft',
        title: 'Entwurf',
        capabilities: [],
      },
      {
        pageId: 'p3',
        path: 'imprint',
        title: 'Impressum',
        capabilities: [],
      },
    ]);
  });

  it('wraps builder read errors as legal.source_failed', async () => {
    const failing = new BuilderLegalSource(() =>
      errAsync(infrastructureError('builder.unavailable', 'down')),
    );

    const result = await failing.listPageCapabilities(websiteId);

    expect(result._unsafeUnwrapErr()).toMatchObject({
      kind: 'infrastructure',
      code: 'legal.source_failed',
    });
  });
});
