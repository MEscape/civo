import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SiteMenu } from '@modules/component-platform/presentation/components/civic/quick-links/site-menu.client';

const mockPathname = vi.hoisted(() => vi.fn<() => string | null>(() => '/de'));
vi.mock('@i18n', () => ({
  I18N_ROUTING: { locales: ['en', 'de'] },
  usePathname: mockPathname,
}));

const LINKS = [
  { label: 'Start', href: '/' },
  { label: 'Services', href: '/services' },
];

describe('SiteMenu', () => {
  it('marks the root link as aria-current="page" on a bare locale path', () => {
    mockPathname.mockReturnValue('/de');
    render(<SiteMenu links={LINKS} label="Main" menuLabel="Menu" />);

    const startLinks = screen.getAllByRole('link', { name: 'Start' });
    expect(startLinks[0]).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('link', { name: 'Services' })[0]).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('matches nested paths cleanly regardless of trailing slashes', () => {
    mockPathname.mockReturnValue('/en/services/');
    render(<SiteMenu links={LINKS} label="Main" menuLabel="Menu" />);

    expect(screen.getAllByRole('link', { name: 'Services' })[0]).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getAllByRole('link', { name: 'Start' })[0]).not.toHaveAttribute('aria-current');
  });

  it('handles a null pathname without marking any link current', () => {
    mockPathname.mockReturnValue(null);
    render(<SiteMenu links={LINKS} label="Main" menuLabel="Menu" />);

    expect(screen.getAllByRole('link', { name: 'Start' })[0]).not.toHaveAttribute('aria-current');
  });

  it('closes the mobile details menu on Escape and returns focus to its summary', () => {
    mockPathname.mockReturnValue('/de');
    const { container } = render(<SiteMenu links={LINKS} label="Main" menuLabel="Menu" />);
    const details = container.querySelector('details');
    const summary = container.querySelector('summary');
    expect(details).not.toBeNull();
    expect(summary).not.toBeNull();

    details!.open = true;
    fireEvent.keyDown(details!, { key: 'Escape' });

    expect(details!.open).toBe(false);
    expect(document.activeElement).toBe(summary);
  });
});
