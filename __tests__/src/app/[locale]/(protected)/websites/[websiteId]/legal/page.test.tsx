import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import LegalPage, {
  generateMetadata,
} from '@/app/[locale]/(protected)/websites/[websiteId]/legal/page';

import { resolveServerComponents } from '../../../../../../support/server-components';

const accessState = vi.hoisted(() => ({
  read: false,
  update: false,
}));

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  notFound: () => {
    throw new Error('not-found');
  },
}));

const mockLegalAccess = () => ({
  may: (permission: string) =>
    permission === 'website.update' ? accessState.update : accessState.read,
});
vi.mock('@/app/_lib/website-access', () => ({
  getWebsiteAccess: async () => mockLegalAccess(),
  requireWebsiteAccess: async () => mockLegalAccess(),
}));

vi.mock('@modules/website', () => ({
  loadWebsite: async () => ({
    isOk: () => true,
    isErr: () => false,
    value: { id: 'site-wue', name: 'Stadt Würzburg' },
  }),
}));

vi.mock('@modules/legal', () => ({
  LegalAdministration: ({
    locale,
    websiteId,
    websiteName,
    canEdit,
  }: {
    locale: string;
    websiteId: string;
    websiteName?: string;
    canEdit: boolean;
  }) => (
    <p>
      legal-admin locale={locale} site={websiteId} name={websiteName} canEdit={String(canEdit)}
    </p>
  ),
}));

vi.mock('@i18n/server', () => ({
  getTranslations: async () => (key: string) => key,
}));

const props = { params: Promise.resolve({ locale: 'de', websiteId: 'site-wue' }) };

describe('website legal administration route', () => {
  it.each([
    { read: true, update: false },
    { read: true, update: true },
  ])('grants access when website.read is permitted: %j', async (perms) => {
    Object.assign(accessState, perms);

    render(await resolveServerComponents(LegalPage(props)));

    expect(
      screen.getByText(
        `legal-admin locale=de site=site-wue name=Stadt Würzburg canEdit=${perms.update}`,
      ),
    ).toBeInTheDocument();
  });

  it.each([
    { read: false, update: false },
    { read: false, update: true },
  ])('throws notFound when website.read is missing: %j', async (perms) => {
    Object.assign(accessState, perms);

    await expect(resolveServerComponents(LegalPage(props))).rejects.toThrow('not-found');
  });

  it('keeps legal administration metadata private', async () => {
    expect(await generateMetadata(props)).toMatchObject({
      robots: { index: false, follow: false },
    });
  });
});
