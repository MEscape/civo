import { Children, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProtectedLayout, { instant } from '@/app/[locale]/(protected)/layout';

import { resolveServerComponents } from '../../../support/server-components';

const authState = vi.hoisted(() => ({
  requireSignedIn: vi.fn(),
}));

vi.mock('@modules/auth', () => ({
  AccountNavigation: () => <div data-testid="account-navigation" />,
  isAuthEnabled: true,
  requireSignedIn: authState.requireSignedIn,
}));
vi.mock('@modules/website/client', () => ({
  websiteRoutes: { list: () => '/websites' },
}));
vi.mock('@components/brand/app-brand', () => ({
  AppBrand: ({ href }: { readonly href: string }) => <a href={href}>Brand</a>,
}));
vi.mock('@components/layout/layout-primitives', () => ({
  AppHeader: ({ children }: { readonly children: ReactNode }) => <header>{children}</header>,
  PageShell: ({ children }: { readonly children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@components/providers/refresh-on-focus', () => ({
  RefreshOnFocus: () => <div data-testid="refresh-on-focus" />,
}));
vi.mock('@components/shared/javascript-required', () => ({
  JavaScriptRequired: ({ message }: { readonly message: string }) => <p>{message}</p>,
}));
vi.mock('@i18n/server', () => ({
  getTranslations: async () => (key: string) => key,
}));

function findElements(
  node: ReactNode,
  predicate: (el: ReactElement<Record<string, unknown>>) => boolean,
): Array<ReactElement<Record<string, unknown>>> {
  if (!isValidElement<Record<string, unknown>>(node)) {
    return [];
  }
  const matches = predicate(node) ? [node] : [];
  return [
    ...matches,
    ...Children.toArray(node.props['children'] as ReactNode).flatMap((child) =>
      findElements(child, predicate),
    ),
  ];
}

describe('ProtectedLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opts out of instant navigation validation because the session gate blocks and redirects', () => {
    expect(instant).toBe(false);
  });

  it('renders RefreshOnFocus and children when signed in', async () => {
    authState.requireSignedIn.mockResolvedValue({ id: 'actor-1' });

    const tree = await ProtectedLayout({
      params: Promise.resolve({ locale: 'de' }),
      children: <div data-testid="protected-child">Child content</div>,
    });

    render(await resolveServerComponents(tree));
    expect(screen.getByTestId('refresh-on-focus')).toBeInTheDocument();
    expect(screen.getByTestId('protected-child')).toBeInTheDocument();
    expect(screen.getByTestId('account-navigation')).toBeInTheDocument();
  });

  it('keeps children outside SignedInGate so an unauthenticated redirect does not drop the child boundary', async () => {
    authState.requireSignedIn.mockRejectedValue(new Error('NEXT_REDIRECT'));

    const tree = await ProtectedLayout({
      params: Promise.resolve({ locale: 'de' }),
      children: <div data-testid="protected-child">Child content</div>,
    });

    const [main] = findElements(tree, (el) => el.type === 'main');
    expect(main).toBeDefined();

    const mainChildren = Children.toArray(main?.props['children'] as ReactNode);
    const gateSuspense = mainChildren.find(
      (child) =>
        isValidElement<Record<string, unknown>>(child) &&
        findElements(
          child,
          (el) => el.type === 'div' && el.props['data-testid'] === 'protected-child',
        ).length === 0 &&
        typeof child.type === 'symbol',
    );
    expect(gateSuspense).toBeDefined();

    const directChild = mainChildren.find(
      (child) =>
        isValidElement<Record<string, unknown>>(child) &&
        child.props['data-testid'] === 'protected-child',
    );
    expect(directChild).toBeDefined();
  });
});
