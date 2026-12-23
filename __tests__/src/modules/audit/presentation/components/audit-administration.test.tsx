import { render, screen } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import type { AuditReaders } from '@modules/audit/application/contracts/audit-views';
import { AuditAdministration } from '@modules/audit/presentation/components/audit-administration';
import en from '@modules/audit/presentation/i18n/en.json';

import { okAsync } from '@lib/result';

import { trailView } from '../support/trail-view';

vi.mock('@i18n/server', () => ({
  getMessages: () => Promise.resolve({}),
  getTranslations: async () => createTranslator({ locale: 'en', messages: en, namespace: 'audit' }),
}));

vi.mock('@modules/audit/presentation/components/audit-log', () => ({
  AuditLog: () => <div data-testid="audit-log" />,
}));

function makeQueries(reach: 'platform' | 'websites'): AuditReaders {
  return {
    getAuditTrail: { execute: () => okAsync(trailView) },
    getAuditTrailAcrossWebsites: {
      execute: () =>
        okAsync({
          ...trailView,
          reach,
          websites: [{ id: '00000000-0000-4000-8000-000000000001', name: 'Town' }],
          isWebsitesTruncated: false,
        }),
    },
    resolveMemberNames: () => okAsync({ names: [], isTruncated: false }),
  };
}

describe('AuditAdministration header framing', () => {
  it('renders the website header for website scope', async () => {
    render(
      await AuditAdministration({
        locale: 'en',
        pathname: '/websites/site-1/audit',
        scope: { kind: 'website', websiteId: '00000000-0000-4000-8000-000000000001' },
        searchParams: {},
        queries: makeQueries('websites'),
      }),
    );

    expect(screen.getByRole('heading', { name: en.audit.page.title })).toBeInTheDocument();
    expect(screen.getByText(en.audit.page.description)).toBeInTheDocument();
  });

  it('renders the platform header for global scope with platform reach', async () => {
    render(
      await AuditAdministration({
        locale: 'en',
        pathname: '/websites/audit',
        scope: { kind: 'global' },
        searchParams: {},
        queries: makeQueries('platform'),
      }),
    );

    expect(screen.getByRole('heading', { name: en.audit.platform.title })).toBeInTheDocument();
    expect(screen.getByText(en.audit.platform.description)).toBeInTheDocument();
  });

  it('renders the across-websites header for global scope with website-scoped reach', async () => {
    render(
      await AuditAdministration({
        locale: 'en',
        pathname: '/websites/audit',
        scope: { kind: 'global' },
        searchParams: {},
        queries: makeQueries('websites'),
      }),
    );

    expect(screen.getByRole('heading', { name: en.audit.across.title })).toBeInTheDocument();
    expect(screen.getByText(en.audit.across.description)).toBeInTheDocument();
  });
});
