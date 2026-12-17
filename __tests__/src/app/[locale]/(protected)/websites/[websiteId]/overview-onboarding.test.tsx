import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { okAsync } from '@lib/result';

import { OverviewOnboarding } from '@/app/[locale]/(protected)/websites/[websiteId]/_components/overview-onboarding';

const mocks = vi.hoisted(() => ({
  heldPermissions: new Set<string>(),
  heldSections: new Set<string>(),
  loadPublicationStatus: vi.fn(),
  getBookingSetup: vi.fn(),
  listDataSourcesWithDatasets: vi.fn(),
  listSavedMaps: vi.fn(),
}));

const mockAccess = () => ({
  may: (permission: string) => mocks.heldPermissions.has(permission),
  maySection: (section: string) => mocks.heldSections.has(section),
});
vi.mock('@/app/_lib/website-access', () => ({
  getWebsiteAccess: async () => mockAccess(),
  requireWebsiteAccess: async () => mockAccess(),
}));

vi.mock('@modules/release', () => ({
  loadPublicationStatus: mocks.loadPublicationStatus,
}));
vi.mock('@modules/release/client', () => ({
  releaseRoutes: { releases: (id: string) => `/websites/${id}/releases` },
}));
vi.mock('@modules/booking', () => ({
  getBookingQueries: () => ({ getBookingSetup: { execute: mocks.getBookingSetup } }),
  isBookingSetupComplete: () => false,
}));
vi.mock('@modules/booking/client', () => ({
  bookingRoutes: { admin: (id: string) => `/websites/${id}/bookings` },
}));
vi.mock('@modules/builder/client', () => ({
  builderRoutes: { create: (id: string) => `/websites/${id}/builder/new` },
}));
vi.mock('@modules/data-sources', () => ({
  getDataSourceQueries: () => ({
    listDataSourcesWithDatasets: { execute: mocks.listDataSourcesWithDatasets },
  }),
}));
vi.mock('@modules/data-sources/client', () => ({
  dataSourceRoutes: { sourceNew: (id: string) => `/websites/${id}/data/new` },
}));
vi.mock('@modules/legal/client', () => ({
  legalRoutes: { admin: (id: string) => `/websites/${id}/legal` },
}));
vi.mock('@modules/map', () => ({
  getMapQueries: () => ({ listSavedMaps: { execute: mocks.listSavedMaps } }),
}));
vi.mock('@modules/map/client', () => ({
  mapRoutes: { create: (id: string) => `/websites/${id}/maps/new` },
}));
vi.mock('@modules/website', () => ({
  OnboardingCard: ({
    steps,
  }: {
    readonly steps: ReadonlyArray<{
      readonly id: string;
      readonly isDone: boolean;
      readonly href: string | null;
    }>;
  }) => (
    <ul>
      {steps.map((step) => (
        <li key={step.id} data-done={String(step.isDone)} data-href={step.href ?? 'none'}>
          {step.id}
        </li>
      ))}
    </ul>
  ),
}));

describe('OverviewOnboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.heldPermissions.clear();
    mocks.heldSections.clear();
    mocks.loadPublicationStatus.mockReturnValue(
      okAsync({
        draft: { pageCount: 1, legalBlocked: true },
        live: null,
      }),
    );
    mocks.getBookingSetup.mockReturnValue(okAsync({}));
    mocks.listDataSourcesWithDatasets.mockReturnValue(okAsync({ total: 0 }));
    mocks.listSavedMaps.mockReturnValue(okAsync({ total: 1 }));
  });

  it('derives page, legal, and publish uniformly from publication status when release.read is held', async () => {
    mocks.heldPermissions.add('release.read');
    mocks.heldPermissions.add('website.update');
    mocks.heldSections.add('releases');

    render(await OverviewOnboarding({ websiteId: 'site-1', locale: 'de' }));

    expect(mocks.loadPublicationStatus).toHaveBeenCalledWith('site-1');
    const items = screen.getAllByRole('listitem');
    expect(items.map((el) => el.textContent)).toEqual(['page', 'legal', 'publish']);
    expect(screen.getByText('legal')).toHaveAttribute('data-done', 'false');
    expect(screen.getByText('legal')).toHaveAttribute('data-href', '/websites/site-1/legal');
    expect(screen.getByText('page')).toHaveAttribute('data-href', 'none');
    expect(screen.getByText('publish')).toHaveAttribute('data-href', '/websites/site-1/releases');
  });

  it('skips loading publication status and section queries when permissions are absent', async () => {
    render(await OverviewOnboarding({ websiteId: 'site-1', locale: 'de' }));

    expect(mocks.loadPublicationStatus).not.toHaveBeenCalled();
    expect(mocks.getBookingSetup).not.toHaveBeenCalled();
    expect(mocks.listDataSourcesWithDatasets).not.toHaveBeenCalled();
    expect(mocks.listSavedMaps).not.toHaveBeenCalled();
    expect(screen.queryAllByRole('listitem')).toEqual([]);
  });
});
